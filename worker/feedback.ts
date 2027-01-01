import { FEEDBACK_CATEGORIES, FEEDBACK_EMAIL_LIMIT, FEEDBACK_GAMES, FEEDBACK_MESSAGE_LIMIT } from '../shared/feedback.ts';
import type { Feedback, FeedbackCategory, FeedbackGame } from '../shared/feedback.ts';

export interface FeedbackEnv {
  FEEDBACK_EMAIL?: SendEmail;
  FEEDBACK_FROM?: string;
  FEEDBACK_RECIPIENTS?: string;
  FEEDBACK_RATE_LIMIT?: RateLimit;
}

const MAX_REQUEST_BYTES = 16 * 1024;

function json(body: Record<string, unknown>, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function fail(error: string, status: number, headers?: Record<string, string>) {
  return json({ ok: false, error }, status, headers);
}

function validEmail(value: string) {
  return value.length <= FEEDBACK_EMAIL_LIMIT && /^[A-Za-z0-9.!#$%&'*+/=?^_{}|~+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(value);
}

class BodyTooLarge extends Error {}

// Bound the body even when Content-Length is missing or inaccurate.
async function readJson(request: Request): Promise<unknown> {
  if (Number(request.headers.get('Content-Length')) > MAX_REQUEST_BYTES) throw new BodyTooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Empty body');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_REQUEST_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new BodyTooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally {
    reader.releaseLock();
  }
}

function parseFeedback(value: unknown): Feedback | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { category, game = '', message, email = '', website = '' } = value as Record<string, unknown>;
  if (typeof category !== 'string' || !FEEDBACK_CATEGORIES.includes(category as FeedbackCategory)) return null;
  if (typeof game !== 'string' || (game !== '' && !FEEDBACK_GAMES.includes(game as FeedbackGame))) return null;
  if (typeof message !== 'string' || message.length > FEEDBACK_MESSAGE_LIMIT || !message.trim()) return null;
  if (typeof email !== 'string' || email.length > FEEDBACK_EMAIL_LIMIT || (email.trim() && !validEmail(email.trim()))) return null;
  if (website !== '') return null; // Honeypot.
  return { category: category as FeedbackCategory, game: game as FeedbackGame | '', message: message.trim(), email: email.trim() };
}

export async function handleFeedback(request: Request, env: FeedbackEnv): Promise<Response> {
  if (request.method !== 'POST') return fail('Method not allowed.', 405, { Allow: 'POST' });
  const origin = request.headers.get('Origin');
  if (origin !== new URL(request.url).origin) return fail('Submit feedback from the game website.', 403);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return fail('Expected JSON feedback.', 415);
  }

  const from = env.FEEDBACK_FROM?.trim();
  const recipients = env.FEEDBACK_RECIPIENTS?.split(',').map(address => address.trim()) ?? [];
  if (!env.FEEDBACK_EMAIL || !env.FEEDBACK_RATE_LIMIT || !from || !validEmail(from) ||
      recipients.length !== 2 || new Set(recipients.map(address => address.toLowerCase())).size !== 2 ||
      recipients.some(address => !validEmail(address))) {
    return fail('Feedback is temporarily unavailable. Please try again later.', 503);
  }

  try {
    // Anonymous users can share IPs, so use a modest allowance. Cloudflare supplies this header.
    const { success } = await env.FEEDBACK_RATE_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
    if (!success) return fail('Too many submissions. Please wait a minute and try again.', 429, { 'Retry-After': '60' });
  } catch {
    return fail('Feedback is temporarily unavailable. Please try again later.', 503);
  }

  let payload: unknown;
  try {
    payload = await readJson(request);
  } catch (error) {
    if (error instanceof BodyTooLarge) return fail('Feedback is too long.', 413);
    return fail('Invalid feedback request.', 400);
  }

  const feedback = parseFeedback(payload);
  if (!feedback) return fail('Please check your feedback fields and try again.', 400);

  try {
    // User input is plain text, never a recipient, sender, custom header or HTML.
    await env.FEEDBACK_EMAIL.send({
      from: { email: from, name: 'Houseparty feedback' },
      to: recipients,
      subject: '[Houseparty] ' + feedback.category,
      text: [
        'Category: ' + feedback.category,
        'Game: ' + (feedback.game || 'Not game-specific'),
        'Reply email: ' + (feedback.email || 'Not provided'),
        '',
        feedback.message,
      ].join('\n'),
      ...(feedback.email ? { replyTo: feedback.email } : {}),
    });
    return json({ ok: true });
  } catch (error) {
    // Log only a provider error code, never addresses, message content or raw errors.
    const code = error instanceof Error && 'code' in error && typeof error.code === 'string' && /^E_[A-Z0-9_]+$/.test(error.code) ? error.code : 'UNKNOWN';
    console.warn('Feedback email send failed:', code);
    return fail('Feedback could not be sent. Please try again later.', 502);
  }
}
