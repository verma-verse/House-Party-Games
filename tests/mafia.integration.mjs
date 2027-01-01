// Run with a local Worker: npm run dev:worker, then npm run test:integration:mafia.
import assert from 'node:assert/strict';

const api = process.env.MAFIA_TEST_API || 'http://127.0.0.1:8787';
const route = '/api/mafia/rooms';
const clients = [];

async function enter(name, code) {
  const url = api + route + (code ? '/' + code + '/join' : '');
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  assert.equal(response.status, 201, await response.clone().text());
  return response.json();
}

async function wait(check, label, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error('Timed out waiting for ' + label);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  return check();
}

async function connect(credentials) {
  const url = api.replace(/^http/, 'ws') + route + '/' + credentials.code + '/socket';
  const client = { socket: new WebSocket(url), state: null, error: null, credentials };
  clients.push(client);
  client.socket.addEventListener('open', () => {
    client.socket.send(JSON.stringify({ type: 'auth', token: credentials.token }));
  });
  client.socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.type === 'state') client.state = message.state;
    else if (message.type === 'error') client.error = message.message;
  });
  await wait(() => client.state || client.error, 'WebSocket authentication');
  assert.ok(client.state, client.error || 'Expected an authenticated state snapshot.');
  return client;
}

async function command(client, data, check, label) {
  client.error = null;
  client.socket.send(JSON.stringify(data));
  await wait(() => check() || client.error, label);
  assert.equal(client.error, null, client.error || undefined);
}

try {
  const host = await connect(await enter('Host'));
  const code = host.credentials.code;
  const players = [host];
  for (const name of ['Alice', 'Bob', 'Charlie', 'Dev']) {
    players.push(await connect(await enter(name, code)));
  }

  await wait(() => players.every(player => player.state?.players.length === 5), 'five-player lobby');
  for (const player of players) {
    await command(
      player,
      { type: 'READY', ready: true },
      () => player.state.players.find(member => member.id === player.state.self)?.ready,
      player.credentials.code + ' player ready',
    );
  }

  await wait(() => host.state.canStart, 'host start permission');
  await command(host, { type: 'START' }, () => host.state.phase === 'night', 'night phase');
  await wait(() => players.every(player => player.state.phase === 'night' && player.state.myRole), 'private role assignments');
  assert.equal(host.state.night.status, 'starting', 'night one begins with a server-owned game-start buffer');
  assert.ok(host.state.night.transitionAt > host.state.serverNow);
  await wait(() => host.state.night?.status === 'opening', 'eyes-closed buffer after game start');
  await wait(() => host.state.night?.status === 'announcing', 'role wake-up announcement window');
  assert.equal(host.state.night.step, 'MAFIA', 'unconfigured Witch is skipped');
  assert.ok(host.state.publicEvents.some(event => event.type === 'NIGHT_STARTED'));
  assert.ok(host.state.publicEvents.some(event => event.type === 'ROLE_WAKE' && event.role === 'MAFIA'));
  await wait(() => host.state.night?.status === 'active', 'server starts action timer after fixed announcement window');

  const assigned = players.map(player => player.state.myRole);
  assert.equal(assigned.filter(role => role === 'MAFIA').length, 1);
  assert.equal(assigned.filter(role => role === 'DOCTOR').length, 1);
  assert.equal(assigned.filter(role => role === 'DETECTIVE').length, 1);
  assert.equal(assigned.filter(role => role === 'VILLAGER').length, 2);

  for (const player of players) {
    assert.equal(player.state.isHost, player === host);
    assert.ok(player.state.players.every(member => member.role === undefined), 'other players’ roles must not be present in the shared list');
  }

  console.log('PASS: Mafia room creation/join, five WebSocket clients, ready/start flow, private roles and role distribution');
} finally {
  for (const client of clients) client.socket.close();
}
