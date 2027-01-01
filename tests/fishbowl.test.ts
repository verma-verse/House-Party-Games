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
