import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommand, createRoom, joinRoom, project } from '../worker/who-am-i.ts';

test('room settings, host authority, duplicate names, capacity and loser counts', () => {
  const room = createRoom('ABC234','Host',0);
  const guest = joinRoom(room,'Guest',1);
  const online = new Set(room.players.map(p=>p.id));
  assert.equal(room.settings.submissionSeconds,60);
  assert.throws(()=>joinRoom(room,'guest',1),/already in use/);
  assert.throws(()=>applyCommand(room,guest.id,{type:'settings',settings:{difficulty:'hard',submissionSeconds:60,losers:1}},1,online),/Only the host/);
  assert.throws(()=>applyCommand(room,room.hostId,{type:'settings',settings:{difficulty:'easy',submissionSeconds:60,losers:2}},1,online),/smaller/);
  for(let i=2;i<30;i++) joinRoom(room,'P'+i,1);
  assert.throws(()=>joinRoom(room,'Full',1),/full/);
  applyCommand(room,room.hostId,{type:'settings',settings:{difficulty:'hard',submissionSeconds:90,losers:29}},1,online);
  applyCommand(room,room.hostId,{type:'kick',playerId:guest.id},1,online);
  assert.equal(room.settings.losers,28);
  assert.ok(!JSON.stringify(project(room,room.hostId,online,1)).includes(room.players[0].token));
});

import { advanceClock, nextAlarm } from '../worker/who-am-i.ts';
import { WORD_BANK } from '../worker/who-words.ts';
test('word bank contains many difficulty-filtered categories and words',()=>{
  assert.ok(Object.keys(WORD_BANK).length>=20);
  for(const levels of Object.values(WORD_BANK))for(const words of Object.values(levels))assert.ok(words.length>=10);
});
function activeRoom(count=3) {
  const room=createRoom('ABC234','Host',0);
  for(let i=1;i<count;i++)joinRoom(room,'P'+i,0);
  const online=new Set(room.players.map(p=>p.id));
  const act=(id:string,command:Parameters<typeof applyCommand>[2],now=1)=>applyCommand(room,id,command,now,online);
  act(room.hostId,{type:'start'});
  return {room,online,act};
}
test('two players can play; category selection, secret suggestions and correct ranking',()=>{
  const {room,online,act}=activeRoom(2);
  const turn=room.turn!;
  const other=room.players.find(p=>p.id!==turn.playerId)!;
  assert.throws(()=>act(other.id,{type:'category',category:'Animals',turnId:turn.id}),/current guesser/);
  act(turn.playerId,{type:'category',category:'Animals',turnId:turn.id},10);
  assert.equal(nextAlarm(room),60_010);
  assert.throws(()=>act(turn.playerId,{type:'suggest',turnId:turn.id,words:['Tiger']}),/cannot submit/);
  act(other.id,{type:'suggest',turnId:turn.id,words:['My secret suggestion']},20);
  assert.equal(room.turn!.stage,'guessing');
  assert.equal(project(room,turn.playerId,online,20).players.find(p=>p.id===turn.playerId)?.word,undefined);
  assert.equal(project(room,other.id,online,20).players.find(p=>p.id===turn.playerId)?.word,'My secret suggestion');
  act(turn.playerId,{type:'correct',turnId:turn.id});
  assert.equal(room.phase,'finished');
  assert.equal(room.players.find(p=>p.id===turn.playerId)?.rank,1);
  assert.equal(project(room,turn.playerId,online,20).players.find(p=>p.id===turn.playerId)?.word,'My secret suggestion');
});
test('suggestions are invisible even to host guesser; deadline selects from available pool or bank',()=>{
  const {room,online,act}=activeRoom(3);
  const turn=room.turn!;
  act(turn.playerId,{type:'category',category:'Animals',turnId:turn.id},10);
  const other=room.players.find(p=>p.id!==turn.playerId)!;
  act(other.id,{type:'suggest',turnId:turn.id,words:['Secret candidate']},20);
  assert.ok(room.players.every(p=>!JSON.stringify(project(room,p.id,online,20)).includes('Secret candidate')));
  assert.equal(advanceClock(room,60_009,online),false);
  assert.equal(advanceClock(room,60_010,online),true);
  assert.equal(room.turn!.stage,'guessing');
  assert.equal(room.players.find(p=>p.id===turn.playerId)?.word,'Secret candidate');
  act(turn.playerId,{type:'next',turnId:turn.id},60_011);
  const second=room.turn!;
  act(second.playerId,{type:'category',category:'Animals',turnId:second.id},60_012);
  advanceClock(room,120_012,online);
  assert.ok(room.players.find(p=>p.id===second.playerId)?.word);
  assert.notEqual(room.players.find(p=>p.id===second.playerId)?.word,'Secret candidate');
  assert.equal(room.turn!.deadline,null);
});
test('turn order rotates, incorrect guesses preserve words and offline guessers wait for host skip',()=>{
  const {room,online,act}=activeRoom(4);
  const first=room.turn!;
  online.delete(first.playerId);
  assert.equal(advanceClock(room,1000,online),false);
  assert.equal(room.turn!.id,first.id);
  act(room.hostId,{type:'skip',turnId:first.id});
  assert.equal(room.turn!.playerId,room.order[1]);
  assert.throws(()=>act(room.hostId,{type:'skip',turnId:first.id}),/no longer active/);
  const second=room.turn!;
  act(second.playerId,{type:'category',category:'Cricketers',turnId:second.id});
  for(const p of room.players.filter(p=>p.id!==second.playerId))act(p.id,{type:'suggest',turnId:second.id,words:['Virat Kohli']});
  assert.equal(room.turn!.stage,'guessing');
  act(second.playerId,{type:'next',turnId:second.id});
  for(let i=0;i<2;i++)act(room.hostId,{type:'skip',turnId:room.turn!.id});
  assert.equal(room.turn!.playerId,first.playerId);
  assert.equal(room.round,2);
  act(room.hostId,{type:'skip',turnId:room.turn!.id});
  assert.equal(room.turn!.playerId,second.playerId);
  assert.equal(room.turn!.stage,'guessing');
  assert.equal(room.players.find(p=>p.id===second.playerId)?.word,'Virat Kohli');
});

test('duplicate suggestions cannot assign the same word to two players; no guessing timer',()=>{
  const {room,online,act}=activeRoom(3);
  let turn=room.turn!;
  act(turn.playerId,{type:'category',category:'Animals',turnId:turn.id});
  for(const p of room.players.filter(p=>p.id!==turn.playerId))act(p.id,{type:'suggest',turnId:turn.id,words:['Tiger','tiger']});
  assert.equal(room.players.find(p=>p.id===turn.playerId)?.word,'Tiger');
  assert.equal(advanceClock(room,99999,online),false);
  act(turn.playerId,{type:'next',turnId:turn.id},99999);
  turn=room.turn!;
  act(turn.playerId,{type:'category',category:'Animals',turnId:turn.id},100000);
  for(const p of room.players.filter(p=>p.id!==turn.playerId))act(p.id,{type:'suggest',turnId:turn.id,words:['  TIGER ']},100001);
  const second=room.players.find(p=>p.id===turn.playerId)?.word;
  assert.ok(second);
  assert.notEqual(second!.toLowerCase(),'tiger');
});
test('host may end early and replay with same settings, fresh words and stale commands rejected',()=>{
  const {room,online,act}=activeRoom(3);
  const turn=room.turn!;
  act(turn.playerId,{type:'category',category:'Animals',turnId:turn.id});
  for(const p of room.players.filter(p=>p.id!==turn.playerId))act(p.id,{type:'suggest',turnId:turn.id,words:['Tiger']});
  const guest=room.players.find(p=>p.id!==room.hostId)!;
  assert.throws(()=>act(guest.id,{type:'end',gameNumber:1}),/Only the host/);
  act(room.hostId,{type:'end',gameNumber:1});
  assert.equal(room.finishedReason,'ended');
  assert.equal(project(room,turn.playerId,online,2).players.find(p=>p.id===turn.playerId)?.word,'Tiger');
  const ids=room.players.map(p=>p.id);
  act(room.hostId,{type:'replay',gameNumber:1});
  assert.equal(room.gameNumber,2);
  assert.deepEqual(room.players.map(p=>p.id),ids);
  assert.ok(room.players.every(p=>p.word===undefined&&p.rank===undefined));
  assert.notEqual(room.turn!.id,turn.id);
  assert.throws(()=>act(room.hostId,{type:'end',gameNumber:1}),/Only the host/);
});
