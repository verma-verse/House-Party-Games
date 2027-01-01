import test from 'node:test';
import assert from 'node:assert/strict';
import { Replica, MemoryReplicaStore } from '../core/runtime/replication/replica.ts';
import type { Outbound, ReplicaRecord } from '../core/runtime/replication/replica.ts';
import { initialRoom, ReplicatedRoom } from '../core/runtime/replication/room.ts';
import * as fishbowl from '../core/games/fishbowl/engine.ts';
import type { Room, Command, Snapshot } from '../shared/fishbowl.ts';

async function cluster<T>(initial: T) {
  const members = ['A', 'B', 'C'];
  const stores = new Map(members.map(id => [id, new MemoryReplicaStore<T>()]));
  const nodes = new Map<string, Replica<T>>();
  const options = (id: string, now: number) => ({
    id, cluster: 'test-room', members, initial, store: stores.get(id)!, now, heartbeatMs: 50,
    electionTimeout: () => 300 + 200 * members.indexOf(id),
  });
  for (const id of members) nodes.set(id, await Replica.open(options(id, 0)));
  let partitions: string[][] = [members];
  async function deliver(from: string, outbox: Outbound<T>[], now: number) {
    const queue = outbox.map(o => ({ from, ...o }));
    let steps = 0;
    while (queue.length) {
      assert.ok(++steps < 1000, 'protocol must make forward progress');
      const item = queue.shift()!;
      if (!partitions.some(group => group.includes(item.from) && group.includes(item.to))) continue;
      const replies = await nodes.get(item.to)!.receive(item.from, item.message, now);
      queue.push(...replies.map(o => ({ from: item.to, ...o })));
    }
  }
  const tick = async (id: string, now: number) => deliver(id, await nodes.get(id)!.tick(now), now);
  return { nodes, stores, deliver, tick, isolate: (...groups: string[][]) => { partitions = groups; },
    restart: async (id: string, now: number) => { nodes.set(id, await Replica.open(options(id, now))); } };
}

test('majority election and commit; unacknowledged entries remain private', async () => {
  const c = await cluster({ score: 0 });
  const a = c.nodes.get('A')!;
  await c.tick('A', 300);
  assert.equal(a.role, 'leader'); assert.equal(a.ready, true);
  const p = await a.propose(s => ({ score: s.score + 1 }));
  assert.equal(p.status, 'proposed');
  assert.equal(a.committed().score, 0);
  assert.equal((await a.propose(s => ({ score: s.score + 1 }))).status, 'busy');
  await c.deliver('A', p.outbox, 301);
  for (const node of c.nodes.values()) assert.equal(node.committed().score, 1);
  await c.restart('B', 302);
  assert.equal(c.nodes.get('B')!.committed().score, 1);
  assert.equal(c.nodes.get('B')!.role, 'follower');
});

test('partitioned old leader cannot commit; new majority overwrites its uncommitted suffix', async () => {
  const c = await cluster({ winner: '' });
  const a = c.nodes.get('A')!, b = c.nodes.get('B')!;
  await c.tick('A', 300);
  c.isolate(['A'], ['B', 'C']);
  const first = await a.propose(() => ({ winner: 'blue' }));
  await c.deliver('A', first.outbox, 310);
  assert.equal(a.committed().winner, '');
  await c.tick('B', 1000);
  assert.equal(b.role, 'leader'); assert.equal(b.ready, true);
  const second = await b.propose(() => ({ winner: 'green' }));
  await c.deliver('B', second.outbox, 1001);
  assert.equal(b.committed().winner, 'green');
  assert.equal(a.committed().winner, '');
  c.isolate(['A', 'B', 'C']);
  await c.tick('B', 1100);
  assert.equal(a.role, 'follower');
  for (const node of c.nodes.values()) assert.equal(node.committed().winner, 'green');
  assert.equal((await a.propose(() => ({ winner: 'blue' }))).status, 'not-leader');
});

test('duplicate votes and isolated candidates cannot elect or commit', async () => {
  const c = await cluster(0);
  c.isolate(['A'], ['B'], ['C']);
  await c.tick('A', 300);
  const a = c.nodes.get('A')!;
  assert.equal(a.role, 'candidate');
  assert.equal((await a.propose(() => 1)).status, 'not-leader');
  assert.equal(a.commitIndex, 1);
  await c.tick('B', 500);
  await c.tick('C', 700);
  c.isolate(['A', 'B', 'C']);
  // Same-term duplicate responses from a single configured peer do not manufacture extra votes.
  await c.tick('A', 1200);
  assert.equal([...c.nodes.values()].filter(n => n.role === 'leader').length, 1);
});

test('durable vote survives restart; failed write cannot emit a successful vote', async () => {
  const initial = 0;
  const store = new MemoryReplicaStore<number>();
  const opts = { id: 'B', cluster: 'vote', members: ['A','B','C'], initial, store, now: 0, electionTimeout: () => 500, heartbeatMs: 50 };
  let b = await Replica.open(opts);
  const vote = { type: 'vote', term: 1, lastIndex: 1, lastTerm: 0 } as const;
  assert.deepEqual((await b.receive('A', vote, 100))[0].message, { type: 'vote-result', term: 1, granted: true });
  b = await Replica.open(opts);
  assert.deepEqual((await b.receive('C', vote, 101))[0].message, { type: 'vote-result', term: 1, granted: false });
  store.save = async (_record: ReplicaRecord<number>) => { throw new Error('Storage failed'); };
  await assert.rejects(b.receive('C', { ...vote, term: 2 }, 102), /Storage failed/);
  assert.equal(b.role, 'follower');
  await assert.rejects(b.tick(1000), /stopped/);
});

test('Fishbowl runs via the replicated shared engine, preserves random choices, privacy and deduplication', async () => {
  const room = fishbowl.createRoom('ABCDEF', 'Host', 0);
  for (const name of ['B','C','D']) fishbowl.joinRoom(room, name, 0);
  const online = new Set(room.players.map(p => p.id));
  const c = await cluster(initialRoom(room, 'fishbowl-v1'));
  await c.tick('A', 300);
  const a = c.nodes.get('A')!;
  const runtime = new ReplicatedRoom<Room, Command, Snapshot>(fishbowl, a, 'fishbowl-v1');
  let seq = 0;
  async function action(playerId: string, command: Command, now: number) {
    const message = { id: 'cmd-' + ++seq, playerId, revision: a.committed().revision, command };
    const result = await runtime.submit(message, now, online);
    assert.equal(result.status, 'proposed');
    assert.equal(runtime.receipt(playerId, message.id), undefined);
    await c.deliver('A', result.outbox, now);
    assert.equal(runtime.receipt(playerId, message.id), a.committed().revision);
    return message;
  }
  await action(room.hostId, { type:'start' }, 310);
  for (const p of room.players) await action(p.id, { type:'submit', cards:['secret-1','secret-2','secret-3'] }, 311);
  assert.deepEqual(c.nodes.get('B')!.committed(), a.committed());
  await action(room.hostId, { type:'play' }, 312);
  const turn = a.committed().room.turn!;
  await action(turn.actorId, { type:'ready', turnId:turn.id }, 313);
  const me = runtime.view(turn.actorId, 314, online).state;
  assert.ok(me.prompt);
  const other = room.players.find(p => p.id !== turn.actorId)!;
  const hidden = runtime.view(other.id, 314, online).state;
  assert.equal(hidden.prompt, undefined);
  assert.ok(!JSON.stringify(hidden).includes('secret-'));
  assert.ok(!JSON.stringify(hidden).includes(other.token));
  const msg = await action(turn.actorId, {type:'correct', turnId:turn.id, cardId:me.prompt!.id}, 315);
  assert.equal((await runtime.submit(msg, 316, online)).status, 'unchanged');
  assert.equal(a.committed().room.scores[turn.team], 1);
  await action(room.hostId, { type:'end' }, 317);
  for (const node of c.nodes.values()) assert.equal(node.committed().room.winner, turn.team);
});
