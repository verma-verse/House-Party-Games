import test from 'node:test';
import assert from 'node:assert/strict';
import { handleFeedback } from '../worker/feedback.ts';
import type { FeedbackEnv } from '../worker/feedback.ts';

const URL = 'https://houseparty.example/api/feedback';
const ORIGIN = 'https://houseparty.example';
const valid = { category: 'Bug report', game: 'Mafia', message: 'Voting got stuck.', email: 'player@example.com', website: '' };

function fixture() {
  const messages: unknown[] = [];
  const keys: string[] = [];
  const env: FeedbackEnv = {
    FEEDBACK_FROM: 'feedback@example.com',
    FEEDBACK_RECIPIENTS: 'dev1@example.net, dev2@example.net',
    FEEDBACK_EMAIL: { send: async message => { messages.push(message); return { messageId: 'test-id' }; } },
    FEEDBACK_RATE_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success: true }; } },
  };
  return { messages, keys, env };
}
function request(payload: unknown = valid, headers: Record<string, string> = {}) {
  return new Request(URL, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1', ...headers }, body: JSON.stringify(payload) });
}

test('sends one plain-text email addressed to both configured developers', async () => {
  const { env, messages, keys } = fixture();
  const response = await handleFeedback(request({ ...valid, to: 'attacker@example.com', from: 'attacker@example.com' }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(keys, ['192.0.2.1']);
  assert.deepEqual(messages, [{
    from: { email: 'feedback@example.com', name: 'Houseparty feedback' },
    to: ['dev1@example.net', 'dev2@example.net'],
    subject: '[Houseparty] Bug report',
    text: 'Category: Bug report\nGame: Mafia\nReply email: player@example.com\n\nVoting got stuck.',
    replyTo: 'player@example.com',
  }]);
});

test('supports anonymous feedback and an optional game', async () => {
  const { env, messages } = fixture();
  const response = await handleFeedback(request({ category: 'General feedback', message: '  Loved it!  ' }), env);
  assert.equal(response.status, 200);
  const message = messages[0] as Record<string, unknown>;
  assert.equal(message.replyTo, undefined);
  assert.equal(message.text, 'Category: General feedback\nGame: Not game-specific\nReply email: Not provided\n\nLoved it!');
});

test('rejects invalid categories, game, message, email, header injection and the honeypot', async () => {
  const { env, messages } = fixture();
  const invalid = [
    null, [], {}, { ...valid, category: 'unknown' }, { ...valid, game: 'unknown' },
    { ...valid, message: '  ' }, { ...valid, message: 'x'.repeat(2001) },
    { ...valid, email: 'not-an-email' }, { ...valid, email: 'a@example.com\r\nBcc: attacker@example.com' },
    { ...valid, website: 'https://spam.example' },
  ];
  for (const payload of invalid) assert.equal((await handleFeedback(request(payload), env)).status, 400);
  assert.equal(messages.length, 0);
});

test('rejects non-POST, cross-origin, missing origin and non-JSON requests', async () => {
  const { env, messages, keys } = fixture();
  const get = await handleFeedback(new Request(URL), env);
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('Allow'), 'POST');
  assert.equal((await handleFeedback(request(valid, { Origin: 'https://elsewhere.example' }), env)).status, 403);
  assert.equal((await handleFeedback(new Request(URL, { method: 'POST', body: '{}' }), env)).status, 403);
  assert.equal((await handleFeedback(request(valid, { 'Content-Type': 'text/plain' }), env)).status, 415);
  assert.equal(messages.length, 0);
  assert.equal(keys.length, 0);
});

test('rejects malformed JSON and oversized requests, including when Content-Length is absent', async () => {
  const { env, messages } = fixture();
  const headers = { Origin: ORIGIN, 'Content-Type': 'application/json' };
  assert.equal((await handleFeedback(new Request(URL, { method: 'POST', headers, body: '{' }), env)).status, 400);
  const body = JSON.stringify({ ...valid, message: 'x'.repeat(17000) });
  assert.equal((await handleFeedback(new Request(URL, { method: 'POST', headers, body }), env)).status, 413);
  assert.equal((await handleFeedback(request(valid, { 'Content-Length': '17000' }), env)).status, 413);
  assert.equal(messages.length, 0);
});

test('stops rate-limited submissions before sending', async () => {
  const { env, messages } = fixture();
  env.FEEDBACK_RATE_LIMIT = { limit: async () => ({ success: false }) };
  const response = await handleFeedback(request(), env);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '60');
  assert.equal(messages.length, 0);
});

test('does not falsely report success when binding, sender or two distinct recipients are missing', async () => {
  const { env, messages } = fixture();
  for (const missing of [
    { FEEDBACK_EMAIL: undefined }, { FEEDBACK_RATE_LIMIT: undefined }, { FEEDBACK_FROM: undefined },
    { FEEDBACK_RECIPIENTS: 'dev1@example.net' }, { FEEDBACK_RECIPIENTS: 'dev1@example.net, DEV1@example.net' },
    { FEEDBACK_RECIPIENTS: 'dev1@example.net, invalid' },
  ]) {
    assert.equal((await handleFeedback(request(), { ...env, ...missing })).status, 503);
  }
  assert.equal(messages.length, 0);
});

test('reports a generic failure on email provider or rate limiter errors', async () => {
  const { env } = fixture();
  env.FEEDBACK_EMAIL = { send: async () => { throw new Error('Private provider error'); } };
  const response = await handleFeedback(request(), env);
  assert.equal(response.status, 502);
  assert.equal((await response.text()).includes('Private provider error'), false);
  env.FEEDBACK_RATE_LIMIT = { limit: async () => { throw new Error('Private rate limiter error'); } };
  assert.equal((await handleFeedback(request(), env)).status, 503);
});
