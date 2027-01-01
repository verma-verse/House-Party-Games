import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceClock, applyCommand, createRoom, joinRoom, nextAlarm, project } from '../worker/engine.ts';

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

function playingRoom(count = 4) {
  const room = createRoom('ABC234', 'Host', 0);
  for (let i = 1; i < count; i++) joinRoom(room, 'P' + i, 0);
  const online = new Set(room.players.map(p => p.id));
  const act = (id: string, command: Parameters<typeof applyCommand>[2], now = 1) => applyCommand(room, id, command, now, online);
  act(room.hostId, {type:'start'});
  for (const p of room.players) act(p.id, {type:'submit', cards:['card A', 'card B', 'card C']});
  act(room.hostId, {type:'play'});
  return {room, online, act};
}
test('turns alternate teams, cycle modes per pair and rotate actors fairly', () => {
  const { room, online, act } = playingRoom();
  const modes = ['description','description','password','password','charades','charades','description','description'];
  const actors = { blue: new Set<string>(), green: new Set<string>() };
  for (let i = 0; i < modes.length; i++) {
    const turn = room.turn!;
    assert.equal(turn.team, i % 2 === 0 ? 'blue' : 'green');
    assert.equal(turn.mode, modes[i]);
    actors[turn.team].add(turn.actorId);
    act(turn.actorId, {type:'ready', turnId:turn.id}, 100_000 * i + 10);
    assert.equal(nextAlarm(room), 100_000 * i + 60_010);
    assert.equal(advanceClock(room, 100_000 * i + 60_010, online), true);
  }
  assert.equal(actors.blue.size, 2);
  assert.equal(actors.green.size, 2);
  assert.equal(room.deck.length, 12);
});

test('only actor sees or controls current card, pass preserves deck, correct scores once', () => {
  const {room, online, act} = playingRoom();
  const t = room.turn!;
  const other = room.players.find(p => p.id !== t.actorId)!.id;
  assert.equal(project(room, t.actorId, online, 1).prompt, undefined);
  assert.throws(() => act(other, {type:'ready',turnId:t.id}), /current actor/);
  act(t.actorId, {type:'ready',turnId:t.id});
  const prompt = project(room, t.actorId, online, 2).prompt!;
  assert.ok(prompt.text);
  assert.equal(project(room, other, online, 2).prompt, undefined);
  assert.ok(!JSON.stringify(project(room, other, online, 2)).includes(prompt.text));
  assert.throws(() => act(other, {type:'correct',turnId:t.id,cardId:prompt.id}), /current actor/);
  act(t.actorId, {type:'pass',turnId:t.id,cardId:prompt.id});
  assert.equal(room.deck.length, 12);
  const next = project(room,t.actorId,online,2).prompt!;
  assert.notEqual(next.id,prompt.id);
  act(t.actorId,{type:'correct',turnId:t.id,cardId:next.id});
  assert.equal(room.scores.blue,1);
  assert.equal(room.deck.length,11);
  assert.throws(() => act(t.actorId,{type:'correct',turnId:t.id,cardId:next.id}), /no longer active/);
  assert.throws(() => act(t.actorId,{type:'pass',turnId:t.id,cardId:room.deck[0].id},60_001), /expired/);
});

test('offline actor is replaced after grace; started timer survives disconnect', () => {
  const {room, online, act} = playingRoom();
  const first = room.turn!;
  online.delete(first.actorId);
  assert.equal(advanceClock(room, 100, online), true);
  assert.equal(nextAlarm(room), 10_100);
  assert.equal(advanceClock(room, 10_099, online), false);
  assert.equal(advanceClock(room, 10_100, online), true);
  assert.notEqual(room.turn!.actorId, first.actorId);
  assert.equal(room.turn!.team, 'blue');
  const replacement = room.turn!;
  act(replacement.actorId, {type:'ready',turnId:replacement.id}, 20_000);
  online.delete(replacement.actorId);
  assert.equal(advanceClock(room, 21_000, online), false);
  assert.equal(room.turn!.id, replacement.id);
  advanceClock(room, 80_000, online);
  assert.equal(room.turn!.team, 'green');
});

test('empty bowl and host manual ending produce authorized final team results', () => {
  const {room, online, act} = playingRoom();
  const t = room.turn!;
  act(t.actorId, {type:'ready',turnId:t.id});
  while(room.phase === 'playing') {
    act(t.actorId, {type:'correct',turnId:t.id,cardId:room.deck[0].id});
  }
  assert.equal(room.winner,'blue');
  assert.equal(room.scores.blue,12);
  assert.equal(project(room,t.actorId,online,2).prompt,undefined);
  assert.ok(room.players.every(p => !p.cards));
  const another = playingRoom();
  assert.throws(() => another.act(another.room.players[1].id,{type:'end'}),/Only the host/);
  another.act(another.room.hostId,{type:'end'});
  assert.equal(another.room.winner,'draw');
});
