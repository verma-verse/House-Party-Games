import assert from 'node:assert/strict';
const api=process.env.FISHBOWL_TEST_API||'http://127.0.0.1:8787';
const route='/api/who-am-i/rooms';
const all=[];
async function wait(check,label) {
  const deadline=Date.now()+8000;
  while(!check()){
    if(Date.now()>deadline)throw Error('Timed out: '+label);
    await new Promise(r=>setTimeout(r,20));
  }
}
async function enter(name,code){
  const response=await fetch(api+route+(code?'/'+code+'/join':''),{method:'POST',body:JSON.stringify({name}),headers:{'Content-Type':'application/json'}});
  assert.equal(response.status,201,await response.clone().text());
  return response.json();
}
async function connect(credentials){
  const client={socket:new WebSocket(api.replace(/^http/,'ws')+route+'/'+credentials.code+'/socket'),state:null,credentials};
  all.push(client);
  client.socket.addEventListener('open',()=>client.socket.send(JSON.stringify({type:'auth',token:credentials.token})));
  client.socket.addEventListener('message',({data})=>{const msg=JSON.parse(data);if(msg.type==='state')client.state=msg.state;else client.error=msg.message;});
  await wait(()=>client.state,'authenticate');
  return client;
}
async function command(client,data,condition,label){
  client.socket.send(JSON.stringify(data));
  await wait(condition,label);
}
try {
  const host=await connect(await enter('Host'));
  const code=host.credentials.code;
  const guest=await connect(await enter('Guest',code));
  await wait(()=>host.state.players.length===2,'two players in lobby');
  await command(host,{type:'start'},()=>[host,guest].every(p=>p.state.phase==='playing'),'start');
  const late=await fetch(api+route+'/'+code+'/join',{method:'POST',body:JSON.stringify({name:'Late'})});
  assert.equal(late.status,400);
  const actor=[host,guest].find(p=>p.state.self===p.state.turn.playerId);
  const other=actor===host?guest:host;
  const turnId=actor.state.turn.id;
  await command(actor,{type:'category',category:'Animals',turnId},()=>[host,guest].every(p=>p.state.turn.stage==='submitting'),'category');
  const deadline=actor.state.turn.deadline;
  assert.equal(typeof deadline,'number');
  assert.equal(actor.state.players.find(p=>p.id===actor.state.self).word,undefined);
  await command(other,{type:'suggest',turnId,words:['Secret unique animal','Another secret animal']},()=>[host,guest].every(p=>p.state.turn.stage==='guessing'),'choose word');
  const word=other.state.players.find(p=>p.id===actor.state.self).word;
  assert.ok(['Secret unique animal','Another secret animal'].includes(word));
  assert.equal(actor.state.players.find(p=>p.id===actor.state.self).word,undefined);
  assert.ok(!JSON.stringify(actor.state).includes(word));
  actor.socket.close();
  const replacement=await connect(actor.credentials);
  assert.equal(replacement.state.self,actor.state.self);
  assert.equal(replacement.state.turn.id,turnId);
  assert.equal(replacement.state.players.find(p=>p.id===actor.state.self).word,undefined);
  await command(replacement,{type:'correct',turnId},()=>replacement.state.phase==='finished','rank first');
  assert.equal(replacement.state.players.find(p=>p.id===actor.state.self).rank,1);
  assert.equal(replacement.state.players.find(p=>p.id===actor.state.self).word,word);
  const actingHost=actor===host?replacement:host;
  await command(actingHost,{type:'replay',gameNumber:1},()=>actingHost.state.gameNumber===2,'replay');
  assert.ok(actingHost.state.players.every(p=>p.word===undefined&&p.rank===undefined));
  assert.equal(actingHost.state.turn.stage,'category');
  console.log('PASS: two players, secret suggestions, private projection, reconnect, ranks and same-room replay');
} finally{
  for(const client of all)client.socket.close();
}
