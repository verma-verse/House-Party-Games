import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoom, joinRoom, applyCommand, project } from '../worker/mr-white.ts';
import type { MrWhiteRoom, MrWhiteCommand } from '../shared/mr-white.ts';
type Action = MrWhiteCommand extends infer C ? C extends {step:number} ? Omit<C,'step'> : never : never;
const now=1000;
function send(room:MrWhiteRoom,id:string,action:Action) {
  applyCommand(room,id,{...action,step:room.step} as MrWhiteCommand,now,new Set(room.players.map(p=>p.id)));
}
function fixture(count=5) {
  const room=createRoom('ABC234','Host',now);
  for(let i=1;i<count;i++)joinRoom(room,'Player '+i,now);
  if(count>=5)send(room,room.hostId,{type:'settings',settings:{...room.settings,whiteCount:1}});
  send(room,room.hostId,{type:'start'});
  return room;
}
function discussion(room:MrWhiteRoom){
  for (const p of room.players) send(room,p.id,{type:'ready'});
  assert.equal(room.phase,'speaking');
  while(room.phase==='speaking')send(room,room.hostId,{type:'next'});
  assert.equal(room.phase,'discussion');
}
function snap(room:MrWhiteRoom,id:string){return project(room,id,new Set(),now);}
test('room limits, host-only start and settings, reconnect identity and private word snapshots',()=>{
  const room=createRoom('ABC234','Host',now);
  assert.throws(()=>send(room,room.hostId,{type:'start'}),/three/);
  const p=joinRoom(room,'Player',now);
  joinRoom(room,'Another',now);
  assert.throws(()=>joinRoom(room,'player',now),/already in use/);
  assert.throws(()=>send(room,p.id,{type:'start'}),/host/);
  assert.throws(()=>send(room,p.id,{type:'settings',settings:room.settings}),/host/);
  send(room,room.hostId,{type:'start'});
  assert.throws(()=>joinRoom(room,'Late',now),/already started/);
  assert.equal(room.phase,'ready');
  for(const player of room.players){
    const snapshot=snap(room,player.id);
    assert.ok(snapshot.myWord);
    assert.ok(snapshot.players.every(x=>!('role' in x)&&!('word' in x)&&!('token' in x)));
    assert.equal(snapshot.revealed,undefined);
    assert.equal(snap(room,player.id).myWord,snapshot.myWord);
  }
});
test('ready, randomized turns, host-only skip and stale commands',()=>{
  const room=fixture();
  for(const p of room.players)send(room,p.id,{type:'ready'});
  assert.equal(room.phase,'speaking');
  const g=room.game!;
  assert.notEqual(g.players.find(p=>p.id===g.speakingOrder[0])!.role,'white');
  const actor=g.speakingOrder[0];
  const other=room.players.find(p=>p.id!==actor && p.id!==room.hostId)!;
  assert.throws(()=>send(room,other.id,{type:'next'}),/speaker/);
  assert.throws(()=>send(room,other.id,{type:'skip'}),/host/);
  const step=room.step;
  send(room,room.hostId,{type:'skip'});
  if(room.phase==='speaking')assert.notEqual(room.game!.players.find(p=>p.id===room.game!.speakingOrder[room.game!.speakerIndex])!.role,'white');
  assert.throws(()=>applyCommand(room,room.hostId,{type:'next',step},now,new Set()),/no longer current/);
});
test('digital ballots are secret; tied highest tally eliminates nobody',()=>{
  const room=fixture(4);
  discussion(room);
  send(room,room.hostId,{type:'open-vote'});
  const [a,b,c,d]=room.players.map(p=>p.id);
  send(room,a,{type:'vote',targetId:b});
  assert.equal(snap(room,b).voting?.cast,1);
  assert.equal(snap(room,b).voteResult,undefined);
  assert.equal(snap(room,b).voting?.selfVoted,false);
  assert.throws(()=>send(room,a,{type:'vote',targetId:c}),/already voted/);
  assert.throws(()=>send(room,b,{type:'vote',targetId:b}),/another living/);
  send(room,b,{type:'vote',targetId:a});
  send(room,c,{type:'vote',targetId:b});
  send(room,d,{type:'vote',targetId:a});
  assert.equal(room.phase,'discussion');
  assert.equal(room.voteResult?.tied,true);
  assert.ok(room.game!.players.every(p=>!p.eliminated));
});
test('unique high vote eliminates player, and host can cancel stalled ballots',()=>{
  const room=fixture();
  discussion(room);
  const target=room.game!.players.find(p=>p.role==='civilian')!;
  send(room,room.hostId,{type:'open-vote'});
  send(room,room.hostId,{type:'cancel-vote'});
  assert.equal(room.phase,'discussion');
  send(room,room.hostId,{type:'open-vote'});
  for(const p of room.players)send(room,p.id,{type:'vote',targetId:p.id===target.id?room.players.find(q=>q.id!==p.id)!.id:target.id});
  assert.equal(room.voteResult?.eliminatedId,target.id);
  assert.equal(room.game!.players.find(p=>p.id===target.id)?.eliminated,true);
});
test('physical elimination triggers Mr White guess, group decision and same-room replay',()=>{
  const room=fixture();
  discussion(room);
  const white=room.game!.players.find(p=>p.role==='white')!;
  assert.equal(snap(room,white.id).myWord,null);
  send(room,room.hostId,{type:'eliminate',targetId:white.id});
  assert.equal(room.phase,'guess');
  assert.equal(snap(room,room.hostId).guesserId,white.id);
  assert.equal(snap(room,room.hostId).revealed,undefined);
  const guest=room.players.find(p=>p.id!==room.hostId)!;
  assert.throws(()=>send(room,guest.id,{type:'judge',correct:true}),/host/);
  send(room,room.hostId,{type:'judge',correct:true});
  assert.equal(room.phase,'finished');
  assert.equal(snap(room,guest.id).result?.side,'white');
  assert.equal(snap(room,guest.id).revealed?.length,5);
  const oldPair=room.game!.pairId;
  send(room,room.hostId,{type:'replay'});
  assert.equal(room.phase,'ready');
  assert.notEqual(room.game!.pairId,oldPair);
  assert.equal(room.ready.length,0);
});
