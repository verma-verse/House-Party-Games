import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommand, createRoom, joinRoom, project } from '../worker/who-am-i.ts';

test('room settings, host authority, duplicate names, capacity and loser counts', () => {
  const room = createRoom('ABC234','Host',0);
  const guest = joinRoom(room,'Guest',1);
  const online = new Set(room.players.map(p=>p.id));
  assert.equal(room.settings.turnSeconds,0);
  assert.throws(()=>joinRoom(room,'guest',1),/already in use/);
  assert.throws(()=>applyCommand(room,guest.id,{type:'settings',settings:{difficulty:'hard',turnSeconds:60,losers:1}},1,online),/Only the host/);
  assert.throws(()=>applyCommand(room,room.hostId,{type:'settings',settings:{difficulty:'easy',turnSeconds:0,losers:2}},1,online),/smaller/);
  for(let i=2;i<30;i++) joinRoom(room,'P'+i,1);
  assert.throws(()=>joinRoom(room,'Full',1),/full/);
  applyCommand(room,room.hostId,{type:'settings',settings:{difficulty:'hard',turnSeconds:90,losers:29}},1,online);
  applyCommand(room,room.hostId,{type:'kick',playerId:guest.id},1,online);
  assert.equal(room.settings.losers,28);
  assert.ok(!JSON.stringify(project(room,room.hostId,online,1)).includes(room.players[0].token));
});
