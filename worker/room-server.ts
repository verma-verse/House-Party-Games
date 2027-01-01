import { DurableObject } from 'cloudflare:workers';
import { requireRule } from './engine.ts';

interface Attachment { playerId?: string }
interface BasePlayer { id: string; token: string; name: string }
interface BaseRoom { code: string; players: BasePlayer[]; expiresAt: number }
export interface RoomEngine<R extends BaseRoom, C, S> {
  createRoom(code: string, name: unknown, now: number): R;
  joinRoom(room: R, name: unknown, now: number): BasePlayer;
  applyCommand(room: R, playerId: string, command: C, now: number, online: Set<string>): void;
  advanceClock(room: R, now: number, online: Set<string>): boolean;
  nextAlarm(room: R): number;
  project(room: R, self: string, online: Set<string>, now: number): S;
}
export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.';
export async function body(request: Request) {
  const data = await request.text();
  requireRule(data.length <= 16_384, 'Request is too large.');
  return JSON.parse(data) as { name?: unknown };
}

export abstract class RoomServer<Env, Room extends BaseRoom, Command, Snapshot> extends DurableObject<Env> {
  protected abstract engine: RoomEngine<Room, Command, Snapshot>;
  private async load(): Promise<Room | undefined> { return this.ctx.storage.get<Room>('room'); }
  private async save(room: Room) {
    await this.ctx.storage.put('room', room);
    const alarm = this.engine.nextAlarm(room);
    if (await this.ctx.storage.getAlarm() !== alarm) await this.ctx.storage.setAlarm(alarm);
  }
  private online(exclude?: WebSocket): Set<string> {
    return new Set(this.ctx.getWebSockets().filter(s => s !== exclude && s.readyState === 1).flatMap(socket => {
      const id = (socket.deserializeAttachment() as Attachment | null)?.playerId;
      return id ? [id] : [];
    }));
  }
  private send(socket: WebSocket, message: { type: 'state'; state: Snapshot } | { type: 'error'; message: string }) {
    try { socket.send(JSON.stringify(message)); } catch { /* socket disconnected */ }
  }
  private broadcast(room: Room, exclude?: WebSocket) {
    const online = this.online(exclude);
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === exclude) continue;
      const id = (socket.deserializeAttachment() as Attachment | null)?.playerId;
      if (!id) continue;
      if (!room.players.some(p => p.id === id)) {
        this.send(socket, { type: 'error', message: 'You were removed from the room.' });
        socket.close(4003, 'Removed');
      } else this.send(socket, { type: 'state', state: this.engine.project(room, id, online, Date.now()) });
    }
  }
  private async expire(room: Room | undefined, now: number) {
    if (!room || room.expiresAt > now) return room;
    for (const socket of this.ctx.getWebSockets()) socket.close(4003, 'Room expired');
    await this.ctx.storage.deleteAll();
    await this.ctx.storage.deleteAlarm();
    return undefined;
  }
  async fetch(request: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        const now = Date.now();
        const room = await this.expire(await this.load(), now);
        const path = new URL(request.url).pathname;
        if (path === '/create') {
          if (room) return json({ error: 'Code collision.' }, 409);
          const payload = await request.json<{ name: unknown; code: string }>();
          const created = this.engine.createRoom(payload.code, payload.name, now);
          await this.save(created);
          return json({ code: created.code, token: created.players[0].token }, 201);
        }
        if (path === '/socket' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
          if (this.ctx.getWebSockets().length >= 64) return json({ error: 'Too many connections.' }, 429);
          const [client, server] = Object.values(new WebSocketPair());
          this.ctx.acceptWebSocket(server);
          server.serializeAttachment({});
          return new Response(null, { status: 101, webSocket: client });
        }
        if (!room) return json({ error: 'Room not found or expired.' }, 404);
        if (path === '/join') {
          const payload = await body(request);
          const player = this.engine.joinRoom(room, payload.name, now);
          await this.save(room);
          this.broadcast(room);
          return json({ code: room.code, token: player.token }, 201);
        }
        return json({ error: 'Not found.' }, 404);
      } catch (error) { return json({ error: errorText(error) }, 400); }
    });
  }
  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    await this.ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      const room = await this.expire(await this.load(), now);
      if (!room) { socket.close(4003, 'Room expired'); return; }
      try {
        requireRule(typeof message === 'string' && message.length <= 16_384, 'Invalid message.');
        const data = JSON.parse(message);
        let playerId = (socket.deserializeAttachment() as Attachment | null)?.playerId;
        if (!playerId) {
          const p = data.type === 'auth' && room.players.find(player => player.token === data.token);
          if (!p) { socket.close(4003, 'Invalid session'); return; }
          playerId = p.id;
          for (const existing of this.ctx.getWebSockets()) {
            if (existing !== socket && (existing.deserializeAttachment() as Attachment | null)?.playerId === playerId) {
              existing.serializeAttachment({});
              existing.close(4000, 'Connected on another tab');
            }
          }
          socket.serializeAttachment({ playerId });
          if (this.engine.advanceClock(room, now, this.online())) await this.save(room);
          this.broadcast(room);
          return;
        }
        if (this.engine.advanceClock(room, now, this.online())) { await this.save(room); this.broadcast(room); }
        this.engine.applyCommand(room, playerId!, data as Command, now, this.online());
        this.engine.advanceClock(room, now, this.online());
        await this.save(room);
        this.broadcast(room);
      } catch (error) { this.send(socket, { type: 'error', message: errorText(error) }); }
    });
  }
  async webSocketClose(socket: WebSocket, _code: number, _reason: string, _clean: boolean) {
    await this.ctx.blockConcurrencyWhile(async () => {
      const room = await this.expire(await this.load(), Date.now());
      if (!room) return;
      if (this.engine.advanceClock(room, Date.now(), this.online(socket))) await this.save(room);
      this.broadcast(room, socket);
    });
  }
  async webSocketError(socket: WebSocket, _error: unknown) { await this.webSocketClose(socket, 1006, '', false); }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const room = await this.expire(await this.load(), Date.now());
      if (!room) return;
      this.engine.advanceClock(room, Date.now(), this.online());
      await this.save(room);
      this.broadcast(room);
    });
  }
}
