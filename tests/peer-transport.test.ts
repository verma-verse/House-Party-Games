import test from 'node:test';
import assert from 'node:assert/strict';
import { createPeerKeys, pairKey, seal, unseal } from '../src/lib/runtime/p2p/crypto.ts';
import { HybridTransport } from '../src/lib/runtime/p2p/hybrid.ts';
import type { EncryptedPacket } from '../shared/peer.ts';

test('pairwise encryption authenticates sender, recipient, room and message ID', async () => {
  const a = await createPeerKeys(), b = await createPeerKeys(), c = await createPeerKeys();
  const ab = await pairKey(a,b.publicKey,'room','A','B');
  const ba = await pairKey(b,a.publicKey,'room','B','A');
  const cb = await pairKey(c,b.publicKey,'room','C','B');
  const packet = await seal(ab,'room','A','B','msg-1',{secret:'private vote'});
  assert.ok(!JSON.stringify(packet).includes('private vote'));
  assert.deepEqual(await unseal(ba,'room','A','B',packet),{secret:'private vote'});
  await assert.rejects(unseal(cb,'room','A','B',packet));
  await assert.rejects(unseal(ba,'room','A','B',{...packet,id:'msg-2'}));
  await assert.rejects(unseal(ba,'other','A','B',packet));
  await assert.rejects(unseal(ba,'room','B','A',packet));
});

test('hybrid transport falls back in one batch, restores direct route, and deduplicates across paths', async () => {
  const a = await createPeerKeys(), b = await createPeerKeys(), c = await createPeerKeys();
  const seen: unknown[] = [], relay: EncryptedPacket[][] = [], direct: EncryptedPacket[] = [];
  const sender = new HybridTransport('A','r',a,packets=>{relay.push(packets);return true;},()=>{});
  const receiver = new HybridTransport('B','r',b,()=>false,(_from,payload)=>seen.push(payload));
  sender.register({id:'B',publicKey:b.publicKey});sender.register({id:'C',publicKey:c.publicKey});
  receiver.register({id:'A',publicKey:a.publicKey});
  let up = false;
  sender.direct('B',{send(packet){if(!up)return false;direct.push(packet);return true;},close(){}});
  assert.deepEqual(await sender.sendBatch([{to:'B',payload:'one',id:'a'},{to:'C',payload:'two',id:'b'}]),{direct:0,relay:2,failed:[]});
  assert.equal(relay.length,1);
  assert.equal(await receiver.receive('A',relay[0][0]),true);
  up=true;
  assert.deepEqual(await sender.sendBatch([{to:'B',payload:'one',id:'a'},{to:'B',payload:'three',id:'c'}]),{direct:2,relay:0,failed:[]});
  assert.equal(await receiver.receive('A',direct[0]),false);
  assert.equal(await receiver.receive('A',direct[1]),true);
  assert.deepEqual(seen,['one','three']);
  assert.throws(()=>sender.register({id:'B',publicKey:c.publicKey}),/key changed/);
  sender.close();receiver.close();
});
