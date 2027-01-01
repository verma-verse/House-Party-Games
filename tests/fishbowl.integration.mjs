// Run with a local Worker: npm run dev:worker (then npm run test:integration).
import assert from 'node:assert/strict';
const api = process.env.FISHBOWL_TEST_API || 'http://127.0.0.1:8787';
const route = '/api/fishbowl/rooms';
const clients = [];
async function enter(name, code) {
  const response = await fetch(api + route + (code ? '/' + code + '/join' : ''), {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({name}),
  });
  assert.equal(response.status, 201, await response.clone().text());
  return response.json();
}
async function connect(credentials) {
  const c = {socket: new WebSocket(api.replace(/^http/, 'ws') + route + '/' + credentials.code + '/socket'), state: null, error: null, credentials};
  clients.push(c);
  c.socket.addEventListener('open', () => c.socket.send(JSON.stringify({type:'auth', token:credentials.token})));
  c.socket.addEventListener('message', event => {
    const msg = JSON.parse(event.data);
    if (msg.type === 'state') c.state = msg.state;
    if (msg.type === 'error') c.error = msg.message;
  });
  await wait(() => c.state, 'authenticated socket');
  return c;
}
async function wait(check, label) {
  const deadline = Date.now() + 8_000;
  while (!check()) {
    if (Date.now() > deadline) throw Error('Timed out waiting for ' + label);
    await new Promise(resolve => setTimeout(resolve,20));
  }
  return check();
}
async function command(client, data, check, label) {
  client.socket.send(JSON.stringify(data));
  await wait(check, label);
}
try {
  const host = await connect(await enter('Host'));
  const code = host.credentials.code;
  const players = [host];
  for (const name of ['Alice','Bob','Charlie']) players.push(await connect(await enter(name,code)));
  await wait(() => players.every(p => p.state.players.length === 4), 'full lobby');
  await command(host,{type:'start'},() => players.every(p => p.state.phase === 'submission'),'submission phase');
  const late = await fetch(api+route+'/'+code+'/join',{method:'POST',body:JSON.stringify({name:'Late'})});
  assert.equal(late.status,400);
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    await command(player,{type:'submit', cards:['secret '+i+' A','secret '+i+' B','secret '+i+' C']},() => player.state.players.find(p=>p.id===player.state.self).submitted,'submitted');
  }
  await wait(() => players.every(p => p.state.phase === 'teams'),'teams phase');
  assert.equal(host.state.cardsRemaining,12);
  assert.ok(players.every(p => !JSON.stringify(p.state).includes('secret')));
  await command(host,{type:'play'},() => players.every(p=>p.state.phase==='playing'),'playing phase');
  const actor = players.find(p => p.state.self === host.state.turn.actorId);
  await command(actor,{type:'ready',turnId:actor.state.turn.id},() => actor.state.prompt,'private prompt');
  assert.ok(players.filter(p=>p!==actor).every(p=>!p.state.prompt));
  const oldCard = actor.state.prompt.id;
  await command(actor,{type:'pass',turnId:actor.state.turn.id,cardId:oldCard},()=>actor.state.prompt.id!==oldCard,'pass');
  assert.equal(actor.state.cardsRemaining,12);
  await command(actor,{type:'correct',turnId:actor.state.turn.id,cardId:actor.state.prompt.id},()=>actor.state.scores.blue===1,'score');
  await wait(()=>players.every(p=>p.state.scores.blue===1),'score broadcast');
  // Reconnection retains identity, deadline, and actor-only card.
  const deadline = actor.state.turn.deadline;
  actor.socket.close();
  const replacement = await connect(actor.credentials);
  assert.equal(replacement.state.self,actor.state.self);
  assert.equal(replacement.state.turn.deadline,deadline);
  assert.ok(replacement.state.prompt);
  const actingHost = actor === host ? replacement : host;
  await command(actingHost,{type:'end'},()=>actingHost.state.phase==='finished','manual finish');
  assert.equal(actingHost.state.winner,'blue');
  console.log('PASS: four WebSocket clients, locked joins, private cards, scoring, reconnection and results');
} finally {
  for (const client of clients) client.socket.close();
}
