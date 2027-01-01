// Platform-independent contract shared by all room runtimes.
export interface BasePlayer { id: string; token: string; name: string }
export interface BaseRoom { code: string; players: BasePlayer[]; expiresAt: number }
export interface RoomEngine<R extends BaseRoom, C, S> {
  createRoom(code: string, name: unknown, now: number): R;
  joinRoom(room: R, name: unknown, now: number): BasePlayer;
  applyCommand(room: R, playerId: string, command: C, now: number, online: Set<string>): void;
  advanceClock(room: R, now: number, online: Set<string>): boolean;
  nextAlarm(room: R): number;
  project(room: R, self: string, online: Set<string>, now: number): S;
}
