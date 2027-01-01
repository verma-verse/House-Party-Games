// Fixed-membership, crash-fault-tolerant Raft protocol. No transport or wall clock dependencies.
// The caller delivers the returned outbox only after the operation resolves (durable write completed).
export interface Entry<T> { term: number; value: T | null }
export interface ReplicaRecord<T> {
  cluster: string;
  members: string[];
  term: number;
  votedFor: string | null;
  log: Entry<T>[];
  commitIndex: number;
}
export interface ReplicaStore<T> {
  load(): Promise<ReplicaRecord<T> | undefined>;
  save(record: ReplicaRecord<T>): Promise<void>;
}
export type ReplicaMessage<T> =
  | { type: 'vote'; term: number; lastIndex: number; lastTerm: number }
  | { type: 'vote-result'; term: number; granted: boolean }
  | { type: 'append'; term: number; prevIndex: number; prevTerm: number; entries: Entry<T>[]; commitIndex: number }
  | { type: 'append-result'; term: number; success: boolean; prevIndex: number; matchIndex: number };
function nonnegative(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) >= 0; }
// Basic wire validation; game payloads and identities must also be authenticated by the runtime.
function validMessage<T>(msg: ReplicaMessage<T>): boolean {
  if (!msg || !nonnegative(msg.term)) return false;
  switch (msg.type) {
    case 'vote': return nonnegative(msg.lastIndex) && nonnegative(msg.lastTerm) && msg.lastTerm <= msg.term;
    case 'vote-result': return typeof msg.granted === 'boolean';
    case 'append': return nonnegative(msg.prevIndex) && nonnegative(msg.prevTerm) && msg.prevTerm <= msg.term &&
      nonnegative(msg.commitIndex) && Array.isArray(msg.entries) && msg.entries.every((entry, index) =>
        entry && Object.hasOwn(entry, 'value') && nonnegative(entry.term) && entry.term <= msg.term &&
        entry.term >= (index === 0 ? msg.prevTerm : msg.entries[index - 1].term));
    case 'append-result': return typeof msg.success === 'boolean' && nonnegative(msg.prevIndex) && nonnegative(msg.matchIndex);
    default: return false;
  }
}
export interface Outbound<T> { to: string; message: ReplicaMessage<T> }
export type ReplicaRole = 'follower' | 'candidate' | 'leader';
export interface ReplicaOptions<T> {
  id: string;
  cluster: string;
  members: readonly string[];
  initial: T;
  store: ReplicaStore<T>;
  now: number;
  // Election timeout must exceed heartbeat interval and vary independently per replica.
  electionTimeout: () => number;
  heartbeatMs: number;
}
export type Proposal<T> =
  | { status: 'proposed'; index: number; outbox: Outbound<T>[] }
  | { status: 'not-leader' | 'busy' | 'unchanged'; outbox: Outbound<T>[] };

export class Replica<T> {
  private record: ReplicaRecord<T>;
  private published: ReplicaRecord<T>;
  private roleValue: ReplicaRole = 'follower';
  private leaderValue: string | null = null;
  private deadline = 0;
  private heartbeat = 0;
  private votes = new Set<string>();
  private nextIndex = new Map<string, number>();
  private matchIndex = new Map<string, number>();
  private queue: Promise<unknown> = Promise.resolve();
  private stopped = false;

  private readonly options: ReplicaOptions<T>;
  private constructor(options: ReplicaOptions<T>, record: ReplicaRecord<T>) {
    this.options = options;
    this.record = record;
    this.published = structuredClone(record);
    this.resetElection(options.now);
  }

  static async open<T>(options: ReplicaOptions<T>): Promise<Replica<T>> {
    const members = [...options.members].sort();
    if (members.length !== 3 || new Set(members).size !== 3 || !members.includes(options.id)) throw new Error('Exactly three distinct replica members are required.');
    if (!options.cluster || options.heartbeatMs <= 0) throw new Error('Invalid replica configuration.');
    const persisted = await options.store.load();
    if (persisted && (persisted.cluster !== options.cluster || JSON.stringify(persisted.members) !== JSON.stringify(members))) throw new Error('Replica store belongs to a different cluster.');
    const record: ReplicaRecord<T> = persisted ?? {
      cluster: options.cluster, members, term: 0, votedFor: null,
      log: [{ term: 0, value: structuredClone(options.initial) }], commitIndex: 1,
    };
    if (!persisted) await options.store.save(structuredClone(record));
    return new Replica({ ...options, members }, record);
  }

  get role(): ReplicaRole { return this.stopped ? 'follower' : this.roleValue; }
  get leader(): string | null { return this.stopped ? null : this.leaderValue; }
  get term(): number { return this.published.term; }
  get commitIndex(): number { return this.published.commitIndex; }
  get ready(): boolean {
    return !this.stopped && this.roleValue === 'leader' &&
      this.published.term === this.record.term && this.published.commitIndex === this.record.log.length;
  }
  committed(): T {
    for (let i = this.published.commitIndex - 1; i >= 0; i--) {
      const entry = this.published.log[i];
      if (entry.value !== null) return structuredClone(entry.value);
    }
    throw new Error('Missing committed initial state.');
  }

  private run<R>(operation: () => R): Promise<R> {
    const task = this.queue.then(async () => {
      if (this.stopped) throw new Error('Replica stopped after storage failure.');
      const before = JSON.stringify(this.record);
      let result: R;
      try { result = operation(); } catch (error) {
        if (JSON.stringify(this.record) !== before) { this.record = structuredClone(this.published); this.stopped = true; }
        throw error;
      }
      if (JSON.stringify(this.record) !== before) {
        try { await this.options.store.save(structuredClone(this.record)); }
        catch (error) { this.stopped = true; throw error; }
        this.published = structuredClone(this.record);
      }
      return structuredClone(result);
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
  private get peers(): string[] { return this.record.members.filter(id => id !== this.options.id); }
  private termAt(index: number): number { return index === 0 ? 0 : this.record.log[index - 1]?.term ?? -1; }
  private resetElection(now: number) {
    const timeout = this.options.electionTimeout();
    if (!(timeout > this.options.heartbeatMs * 2)) throw new Error('Election timeout too short.');
    this.deadline = now + timeout;
  }
  private follow(term: number, now: number, leader: string | null = null) {
    if (term > this.record.term) {
      this.record.term = term;
      this.record.votedFor = null;
    }
    this.roleValue = 'follower'; this.leaderValue = leader;
    this.votes.clear(); this.nextIndex.clear(); this.matchIndex.clear();
    this.resetElection(now);
  }
  private send(to: string, message: ReplicaMessage<T>): Outbound<T> { return { to, message }; }
  private appendTo(peer: string): Outbound<T> {
    const next = this.nextIndex.get(peer) ?? this.record.log.length + 1;
    return this.send(peer, {
      type: 'append', term: this.record.term, prevIndex: next - 1, prevTerm: this.termAt(next - 1),
      entries: this.record.log.slice(next - 1), commitIndex: this.record.commitIndex,
    });
  }
  private broadcast(): Outbound<T>[] { return this.peers.map(peer => this.appendTo(peer)); }
  private elect(now: number): Outbound<T>[] {
    this.roleValue = 'candidate'; this.leaderValue = null;
    this.record.term++;
    this.record.votedFor = this.options.id;
    this.votes = new Set([this.options.id]);
    this.resetElection(now);
    return this.peers.map(peer => this.send(peer, {
      type: 'vote', term: this.record.term, lastIndex: this.record.log.length, lastTerm: this.termAt(this.record.log.length),
    }));
  }
  private becomeLeader(now: number): Outbound<T>[] {
    this.roleValue = 'leader'; this.leaderValue = this.options.id;
    const next = this.record.log.length + 1;
    this.nextIndex = new Map(this.peers.map(peer => [peer, next]));
    this.matchIndex = new Map(this.peers.map(peer => [peer, 0]));
    // A current-term no-op lets a new leader commit inherited entries safely.
    this.record.log.push({ term: this.record.term, value: null });
    this.heartbeat = now + this.options.heartbeatMs;
    return this.broadcast();
  }
  tick(now: number): Promise<Outbound<T>[]> {
    return this.run(() => {
      if (this.roleValue === 'leader') {
        if (now < this.heartbeat) return [];
        this.heartbeat = now + this.options.heartbeatMs;
        return this.broadcast();
      }
      return now >= this.deadline ? this.elect(now) : [];
    });
  }
  propose(update: (committed: T) => T | null): Promise<Proposal<T>> {
    return this.run(() => {
      if (this.roleValue !== 'leader') return { status: 'not-leader', outbox: [] };
      if (this.record.commitIndex !== this.record.log.length) return { status: 'busy', outbox: [] };
      const value = update(this.committed());
      if (value === null) return { status: 'unchanged', outbox: [] };
      this.record.log.push({ term: this.record.term, value: structuredClone(value) });
      return { status: 'proposed', index: this.record.log.length, outbox: this.broadcast() };
    });
  }
  receive(from: string, msg: ReplicaMessage<T>, now: number): Promise<Outbound<T>[]> {
    return this.run(() => {
      if (!this.peers.includes(from) || !validMessage(msg)) return [];
      if (msg.term > this.record.term) this.follow(msg.term, now);
      const term = this.record.term;
      if (msg.type === 'vote') {
        const fresh = msg.lastTerm > this.termAt(this.record.log.length) ||
          (msg.lastTerm === this.termAt(this.record.log.length) && msg.lastIndex >= this.record.log.length);
        const granted = msg.term === term && fresh && (this.record.votedFor === null || this.record.votedFor === from);
        if (granted) { this.record.votedFor = from; this.resetElection(now); }
        return [this.send(from, { type: 'vote-result', term, granted })];
      }
      if (msg.type === 'vote-result') {
        if (msg.term !== term || this.roleValue !== 'candidate' || !msg.granted) return [];
        this.votes.add(from);
        return this.votes.size >= 2 ? this.becomeLeader(now) : [];
      }
      if (msg.type === 'append') {
        const reject = () => [this.send(from, { type: 'append-result', term, success: false, prevIndex: msg.prevIndex, matchIndex: 0 })];
        if (msg.term < term) return reject();
        this.follow(term, now, from);
        if (msg.prevIndex < 0 || msg.prevIndex > this.record.log.length || this.termAt(msg.prevIndex) !== msg.prevTerm) return reject();
        // Keep committed history immutable, even if presented with a conflicting suffix.
        for (let i = 0; i < msg.entries.length; i++) {
          const index = msg.prevIndex + i + 1;
          const existing = this.record.log[index - 1];
          if (!existing || existing.term !== msg.entries[i].term) {
            if (index <= this.record.commitIndex) return reject();
            this.record.log.splice(index - 1, this.record.log.length, ...structuredClone(msg.entries.slice(i)));
            break;
          }
        }
        const matchIndex = msg.prevIndex + msg.entries.length;
        this.record.commitIndex = Math.max(this.record.commitIndex, Math.min(msg.commitIndex, matchIndex));
        return [this.send(from, { type: 'append-result', term, success: true, prevIndex: msg.prevIndex, matchIndex })];
      }
      if (msg.type !== 'append-result' || this.roleValue !== 'leader' || msg.term !== term) return [];
      if (!msg.success) {
        const next = this.nextIndex.get(from)!;
        // An old rejection must not roll back a later successful replication.
        if (msg.prevIndex !== next - 1) return [];
        const lower = (this.matchIndex.get(from) ?? 0) + 1;
        this.nextIndex.set(from, Math.max(lower, next - 1));
        return next > lower ? [this.appendTo(from)] : [];
      }
      if (msg.matchIndex > this.record.log.length || msg.matchIndex < msg.prevIndex) return [];
      const matched = Math.max(this.matchIndex.get(from) ?? 0, msg.matchIndex);
      this.matchIndex.set(from, matched); this.nextIndex.set(from, matched + 1);
      for (let i = this.record.log.length; i > this.record.commitIndex; i--) {
        if (this.termAt(i) === term && this.peers.some(peer => (this.matchIndex.get(peer) ?? 0) >= i)) {
          this.record.commitIndex = i;
          return this.broadcast();
        }
      }
      return matched < this.record.log.length ? [this.appendTo(from)] : [];
    });
  }
}

export class MemoryReplicaStore<T> implements ReplicaStore<T> {
  private record?: ReplicaRecord<T>;
  async load() { return this.record && structuredClone(this.record); }
  async save(record: ReplicaRecord<T>) { this.record = structuredClone(record); }
}
