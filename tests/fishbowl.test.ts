import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommand, createRoom, joinRoom, project } from '../worker/engine.ts';

test('room creation, joining, host settings and kicking enforce lobby authority', () => {
  const room = createRoom('ABC234', 'Host', 0);
  const guest = joinRoom(room, 'Guest', 1);
  assert.throws(() => joinRoom(room, 'guest', 2), /already in use/);
  assert.throws(() => applyCommand(room, guest.id, { type: 'kick', playerId: room.hostId }, 2, new Set()), /Only the host/);
  assert.throws(() => applyCommand(room, room.hostId, { type: 'settings', settings: { cardsPerPlayer: 2, turnSeconds: 60, modes: ['description'] } }, 2, new Set()), /3–10/);
  applyCommand(room, room.hostId, { type: 'settings', settings: { cardsPerPlayer: 4, turnSeconds: 90, modes: ['charades', 'description'] } }, 2, new Set());
  assert.deepEqual(room.settings.modes, ['description', 'charades']);
  const view = project(room, guest.id, new Set([guest.id]), 3);
  assert.equal(view.players.find(p => p.id === guest.id)?.online, true);
  assert.ok(!JSON.stringify(view).includes(guest.token));
  assert.ok(!JSON.stringify(view).includes(room.players[0].token));
  applyCommand(room, room.hostId, { type: 'kick', playerId: guest.id }, 4, new Set());
  assert.equal(room.players.length, 1);
});

test('room limits and locked joins are enforced', () => {
  const room = createRoom('ABC234', 'Host', 0);
  for (let i = 1; i < 30; i++) joinRoom(room, 'Player ' + i, 1);
  assert.throws(() => joinRoom(room, 'One more', 1), /full/);
  room.phase = 'submission';
  assert.throws(() => joinRoom(room, 'Late', 2), /already started/);
});

test('exact private submissions are locked, duplicates allowed, and odd teams balanced', () => {
  const room = createRoom('ABC234', 'Host', 0);
  for (let i = 1; i < 5; i++) joinRoom(room, 'P' + i, 1);
  const online = new Set(room.players.map(p => p.id));
  assert.throws(() => applyCommand(room, room.players[1].id, { type: 'start' }, 2, online), /Only the host/);
  applyCommand(room, room.hostId, { type: 'start' }, 2, online);
  assert.throws(() => applyCommand(room, room.hostId, { type: 'submit', cards: ['thing'] }, 3, online), /exactly/);
  for (const p of room.players) {
    applyCommand(room, p.id, { type: 'submit', cards: ['inside joke', 'inside joke', 'celebrity'] }, 3, online);
    assert.ok(!JSON.stringify(project(room, room.hostId, online, 3)).includes('inside joke'));
    if (room.phase === 'submission') assert.throws(() => applyCommand(room, p.id, { type: 'submit', cards: ['a','b','c'] }, 3, online), /cannot be edited/);
  }
  assert.equal(room.phase, 'teams');
  assert.equal(room.deck.length, 15);
  const blue = room.players.filter(p => p.team === 'blue');
  const green = room.players.filter(p => p.team === 'green');
  assert.equal(Math.abs(blue.length - green.length), 1);
  applyCommand(room, room.hostId, { type: 'swap', first: blue[0].id, second: green[0].id }, 4, online);
  assert.equal(blue[0].team, 'green');
  assert.equal(green[0].team, 'blue');
  const larger = room.players.filter(p => p.team === (blue.length > green.length ? 'blue' : 'green'));
  applyCommand(room, room.hostId, { type: 'move', playerId: larger[0].id }, 4, online);
  assert.equal(room.players.filter(p => p.team === larger[0].team).length, 3);
});

test('three players cannot start submissions', () => {
  const room = createRoom('ABC234', 'Host', 0);
  joinRoom(room, 'P2', 1); joinRoom(room, 'P3', 1);
  assert.throws(() => applyCommand(room, room.hostId, {type:'start'}, 2, new Set()), /four/);
});
