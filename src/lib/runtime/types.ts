import type { Credentials } from '../../../shared/fishbowl';

export type RoomStatus = 'connecting' | 'connected' | 'disconnected' | 'invalid' | 'replaced';
export type RoomMessage<Snapshot> = { type: 'state'; state: Snapshot } | { type: 'error'; message: string };
export interface RoomObserver<Snapshot> {
  status(status: RoomStatus, reason?: string): void;
  message(message: RoomMessage<Snapshot>): void;
}
export interface RoomConnection<Command> {
  send(command: Command): boolean;
  close(): void;
}
/** UI-facing port. A runtime can run remotely, locally or on another peer. */
export interface RoomClientAdapter<Snapshot, Command> {
  enterRoom(name: string, code?: string): Promise<Credentials>;
  connect(code: string, token: string, observer: RoomObserver<Snapshot>): RoomConnection<Command>;
}
