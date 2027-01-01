import assert from 'node:assert/strict';
import { createPeerKeys, pairKey, seal, unseal } from '../src/lib/runtime/p2p/crypto.ts';
const api = process.env.FISHBOWL_TEST_API || 'http://127.0.0.1:8787';
const route = '/api/peer/rooms';
const sockets = [];
async function wait(check,label) {
  const deadline = Date.now()+8000;
  while(!check()) {
    if(Date.now()>deadline) throw new Error('Timed out: '+label);
    await new Promise(r=>setTimeout(r,20));
  }
  return check();
}
async function enter(keys,code) {
  const r = await fetch(api+route+(code?'/'+code+'/join':''),{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({publicKey:keys.publicKey}),
  });
  assert.equal(r.status,201,await r.clone().text());
  return r.json();
}
function connect(credentials,token=credentials.token) {
  const socket=new WebSocket(api.replace(/^http/,'ws')+route+'/'+credentials.code+'/socket');
  sockets.push(socket);
  const messages=[];
  let closed;
  socket.addEventListener('open',()=>socket.send(JSON.stringify({type:'auth',token})));
  socket.addEventListener('message',event=>messages.push(JSON.parse(event.data)));
  socket.addEventListener('close',event=>{closed=event.code;});
  return {socket,messages,closed:()=>closed,send:message=>socket.send(JSON.stringify(message))};
}
try {
  const a=await createPeerKeys(),b=await createPeerKeys(),c=await createPeerKeys();
  const host=await enter(a),guest=await enter(b,host.code),other=await enter(c,host.code);
  const ca=connect(host),cb=connect(guest),cc=connect(other);
  await wait(()=>[ca,cb,cc].every(client=>client.messages.some(m=>m.type==='roster'&&m.peers.length===3)),'authenticated directory');
  const invalid=connect(guest,'invalid');
  await wait(()=>invalid.closed()===4003,'reject invalid token');
  const roster=ca.messages.find(m=>m.type==='roster');
  assert.equal(roster.roomId,host.roomId);
  assert.ok(!JSON.stringify(roster).includes(host.token));
  cb.send({type:'signal',to:host.peerId,from:other.peerId,description:{type:'offer',sdp:'v=0',attempt:'test-1'}});
  await wait(()=>ca.messages.find(m=>m.type==='signal'),'targeted signal');
  assert.equal(ca.messages.find(m=>m.type==='signal').from,guest.peerId);
  assert.ok(!cc.messages.some(m=>m.type==='signal'));
  const ab=await pairKey(a,b.publicKey,host.roomId,host.peerId,guest.peerId);
  const ac=await pairKey(a,c.publicKey,host.roomId,host.peerId,other.peerId);
  const p1=await seal(ab,host.roomId,host.peerId,guest.peerId,'one',{secret:'guest only'});
  const p2=await seal(ac,host.roomId,host.peerId,other.peerId,'two',{secret:'other only'});
  ca.send({type:'relay',packets:[p1,p2]});
  await wait(()=>cb.messages.some(m=>m.type==='relay')&&cc.messages.some(m=>m.type==='relay'),'batched relay');
  const r1=cb.messages.find(m=>m.type==='relay'),r2=cc.messages.find(m=>m.type==='relay');
  assert.equal(r1.from,host.peerId);assert.equal(r1.packet.id,'one');assert.equal(r2.packet.id,'two');
  const ba=await pairKey(b,a.publicKey,host.roomId,guest.peerId,host.peerId);
  assert.deepEqual(await unseal(ba,host.roomId,host.peerId,guest.peerId,r1.packet),{secret:'guest only'});
  await assert.rejects(unseal(ba,host.roomId,host.peerId,guest.peerId,r2.packet));
  cb.send({type:'lock'});
  await wait(()=>cb.messages.some(m=>m.type==='error'),'non-host lock rejected');
  ca.send({type:'lock'});
  await wait(()=>ca.messages.some(m=>m.type==='roster'&&m.locked),'lobby locked');
  const late=await fetch(api+route+'/'+host.code+'/join',{method:'POST',body:JSON.stringify({publicKey:c.publicKey})});
  assert.equal(late.status,403);
  console.log('PASS: authenticated peer directory, targeted signaling, encrypted batch relay, and admission lock');
} finally {
  for (const socket of sockets) socket.close();
}
