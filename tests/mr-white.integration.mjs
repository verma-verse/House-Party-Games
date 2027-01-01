// Run against a local Worker: npm run dev:worker, then npm run test:integration:mr-white.
import assert from 'node:assert/strict';
const api=process.env.MR_WHITE_TEST_API || 'http://127.0.0.1:8787';
const route='/api/mr-white/rooms';
const clients=[];
async function wait(check,label){
  const end=Date.now()+12000;
  while(!check()){
    if(Date.now()>end)throw Error('Timed out waiting for '+label);
    await new Promise(resolve=>setTimeout(resolve,20));
  }
}
async function join(name,code){
  const response=await fetch(api+route+(code?'/'+code+'/join':''),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
  assert.equal(response.status,201,await response.clone().text());
  return response.json();
}
async function connect(credentials){
  const socket=new WebSocket(api.replace(/^http/,'ws')+route+'/'+credentials.code+'/socket');
  const c={socket,credentials,state:null,error:null};
  clients.push(c);
  socket.addEventListener('open',()=>socket.send(JSON.stringify({type:'auth',token:credentials.token})));
  socket.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.type==='state')c.state=m.state;else if(m.type==='error')c.error=m.message;});
  await wait(()=>c.state||c.error,'authentication');
  assert.ok(c.state,c.error);
  return c;
}
async function send(c,action,check,label){
  c.error=null;
  c.socket.send(JSON.stringify({...action,step:c.state.step}));
  await wait(()=>check()||c.error,label);
  assert.equal(c.error,null,label+': '+c.error);
}
try{
  const host=await connect(await join('Host'));
  const code=host.credentials.code;
  const players=[host];
  for(const name of ['Alice','Bob','Charlie','Dev'])players.push(await connect(await join(name,code)));
  await wait(()=>players.every(c=>c.state.players.length===5),'five-player lobby');
  await send(host,{type:'settings',settings:{...host.state.settings,whiteCount:1}},()=>host.state.settings.whiteCount===1,'settings');
  await send(host,{type:'start'},()=>host.state.phase==='ready','start');
  await wait(()=>players.every(c=>c.state.phase==='ready'),'private reveal');
  assert.equal(players.filter(c=>c.state.myWord===null).length,1);
  assert.equal(players.filter(c=>typeof c.state.myWord==='string').length,4);
  for(const c of players){
    assert.equal(c.state.revealed,undefined);
    assert.ok(c.state.players.every(p=>p.role===undefined&&p.word===undefined&&p.token===undefined));
  }
  for(const c of players)await send(c,{type:'ready'},()=>c.state.players.find(p=>p.id===c.state.self)?.ready,'ready');
  await wait(()=>players.every(c=>c.state.phase==='speaking'),'speaking');
  const white=players.find(c=>c.state.myWord===null);
  assert.notEqual(host.state.speakerId,white.state.self);
  const oldStep=host.state.step;
  await send(host,{type:'skip'},()=>host.state.step>oldStep,'skip');
  while(host.state.phase==='speaking'){
    const step=host.state.step;
    await send(host,{type:'next'},()=>host.state.step>step,'next speaker');
  }
  assert.equal(host.state.phase,'discussion');
  await send(host,{type:'open-vote'},()=>host.state.phase==='voting','open vote');
  await wait(()=>players.every(c=>c.state.phase==='voting'),'vote state');
  const [a,b,c]=players.map(p=>p.state.self);
  const targets=[b,a,a,b,c];
  for(const [i,client] of players.entries()){
    await send(client,{type:'vote',targetId:targets[i]},()=>client.state.voting?.selfVoted||client.state.phase==='discussion','vote');
  }
  await wait(()=>players.every(c=>c.state.phase==='discussion'),'tie');
  assert.equal(host.state.voteResult.tied,true);
  assert.ok(host.state.players.every(p=>!p.eliminated));
  await send(host,{type:'eliminate',targetId:white.state.self},()=>host.state.phase==='guess','physical vote');
  assert.equal(host.state.guesserId,white.state.self);
  await send(host,{type:'judge',correct:true},()=>host.state.phase==='finished','guess decision');
  await wait(()=>players.every(c=>c.state.phase==='finished'),'results');
  assert.equal(host.state.result.side,'white');
  assert.equal(host.state.revealed.length,5);
  await send(host,{type:'replay'},()=>host.state.phase==='ready','replay');
  await wait(()=>players.every(c=>c.state.phase==='ready'),'replay private words');
  assert.ok(players.every(c=>c.state.revealed===undefined));
  console.log('PASS: Mr White room creation, private reveals, ready, skip, tied digital vote, physical vote, group guess, replay');
}finally{for(const c of clients)c.socket.close();}
