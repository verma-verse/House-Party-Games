import type { BaseRoom, RoomEngine } from '../engine.ts';
import { Replica } from './replica.ts';
import type { Proposal } from './replica.ts';

/** Only trusted replica devices receive this record. Normal players receive project() output. */
export interface CommittedRoom<R> {
  room: R;
  revision: number;
  engineVersion: string;
  receipts: Record<string, number>;
}
export interface RoomCommand<C> {
  id: string;
  playerId: string;
  revision: number;
  command: C;
}
export function initialRoom<R>(room: R, engineVersion: string): CommittedRoom<R> {
  return { room: structuredClone(room), revision: 0, engineVersion, receipts: {} };
}

/**
 * A state-machine adapter around existing mutation-based game engines.
 * Execute rules once at the leader and replicate the resulting snapshot (including random outcomes).
 * Replicas never independently reroll or advance the clock.
 */
export class ReplicatedRoom<R extends BaseRoom, C, S> {
  private readonly engine: RoomEngine<R, C, S>;
  readonly replica: Replica<CommittedRoom<R>>;
  private readonly version: string;
  constructor(engine: RoomEngine<R, C, S>, replica: Replica<CommittedRoom<R>>, version: string) {
    this.engine = engine; this.replica = replica; this.version = version;
    if (replica.committed().engineVersion !== version) throw new Error('Incompatible game engine version.');
  }
  private update(fn: (state: CommittedRoom<R>) => boolean): Promise<Proposal<CommittedRoom<R>>> {
    return this.replica.propose(state => {
      if (state.engineVersion !== this.version) throw new Error('Incompatible game engine version.');
      if (!fn(state)) return null;
      state.revision++;
      return state;
    });
  }
  submit(message: RoomCommand<C>, now: number, online: Set<string>): Promise<Proposal<CommittedRoom<R>>> {
    return this.update(state => {
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(message.id)) throw new Error('Invalid command ID.');
      if (!state.room.players.some(player => player.id === message.playerId)) throw new Error('Unknown player.');
      const key = message.playerId + ':' + message.id;
      if (Object.hasOwn(state.receipts, key)) return false;
      if (message.revision !== state.revision) throw new Error('Stale room revision; request a fresh view.');
      // Preserve Cloudflare ordering: time transitions precede the player's command.
      // A clock-only transition is proposed separately so rejected commands cannot discard it.
      if (this.engine.advanceClock(state.room, now, online)) return true;
      this.engine.applyCommand(state.room, message.playerId, message.command, now, online);
      this.engine.advanceClock(state.room, now, online);
      state.receipts[key] = state.revision + 1;
      return true;
    });
  }
  advanceClock(now: number, online: Set<string>) {
    return this.update(state => this.engine.advanceClock(state.room, now, online));
  }
  view(playerId: string, now: number, online: Set<string>): { revision: number; state: S } {
    const state = this.replica.committed();
    if (!state.room.players.some(player => player.id === playerId)) throw new Error('Unknown player.');
    return { revision: state.revision, state: this.engine.project(state.room, playerId, online, now) };
  }
  receipt(playerId: string, commandId: string): number | undefined {
    return this.replica.committed().receipts[playerId + ':' + commandId];
  }
}
