import { DurableObject } from 'cloudflare:workers';
import { ROOM_TTL } from '../shared/mafia.ts';
import type { Command, Room, ServerMessage, Snapshot } from '../shared/mafia.ts';
import {
  advanceClock,
  applyCommand,
  claimHostIfMissing,
  createRoom,
  handleDisconnect,
  handleReconnect,
  joinRoom,
  nextAlarm,
  project,
} from './mafia-engine.ts';

interface Env {}
interface Attachment { playerId?: string }

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

async function readBody(request: Request): Promise<{ name?: unknown }> {
  const raw = await request.text();
  if (raw.length > 16_384) throw new Error('Request is too large.');
  return JSON.parse(raw) as { name?: unknown };
}

export class MafiaRoom extends DurableObject<Env> {
  private async load(): Promise<Room | undefined> {
    return this.ctx.storage.get<Room>('room');
  }

  private async save(room: Room): Promise<void> {
    await this.ctx.storage.put('room', room);
    const alarm = nextAlarm(room);
    if (await this.ctx.storage.getAlarm() !== alarm) await this.ctx.storage.setAlarm(alarm);
  }

  private online(exclude?: WebSocket): Set<string> {
    return new Set(this.ctx.getWebSockets().filter(socket => socket !== exclude && socket.readyState === 1).flatMap(socket => {
      const playerId = (socket.deserializeAttachment() as Attachment | null)?.playerId;
      return playerId ? [playerId] : [];
    }));
  }

  private send(socket: WebSocket, message: ServerMessage): void {
    try { socket.send(JSON.stringify(message)); } catch { /* Socket is already disconnected. */ }
  }

  private broadcast(room: Room, exclude?: WebSocket): void {
    const online = this.online(exclude);
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === exclude) continue;
      const playerId = (socket.deserializeAttachment() as Attachment | null)?.playerId;
      if (!playerId) continue;
      if (!room.players.some(player => player.id === playerId)) {
        this.send(socket, { type: 'error', message: 'You are no longer in this room.' });
        socket.close(4003, 'Removed from room');
        continue;
      }
      this.send(socket, { type: 'state', state: project(room, playerId, online, Date.now()) });
    }
  }

  private async expire(room: Room | undefined, now: number): Promise<Room | undefined> {
    if (!room || room.expiresAt > now) return room;
    if (this.online().size > 0) {
      // Connected rooms stay alive; the idle TTL applies only after everyone disconnects.
      room.expiresAt = now + ROOM_TTL;
      await this.save(room);
      return room;
    }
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

        if (path === '/create' && request.method === 'POST') {
          if (room) return json({ error: 'Code collision.' }, 409);
          const payload = await request.json<{ name: unknown; code: string }>();
          const created = createRoom(payload.code, payload.name, now);
          await this.save(created);
          return json({ code: created.code, token: created.players[0].token }, 201);
        }

        if (!room) return json({ error: 'Room not found or expired.' }, 404);

        if (path === '/join' && request.method === 'POST') {
          const payload = await readBody(request);
          const player = joinRoom(room, payload.name, now);
          await this.save(room);
          this.broadcast(room);
          return json({ code: room.code, token: player.token }, 201);
        }

        if (path === '/socket' && request.method === 'GET' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
          if (this.ctx.getWebSockets().length >= 64) return json({ error: 'Too many connections.' }, 429);
          const [client, server] = Object.values(new WebSocketPair());
          this.ctx.acceptWebSocket(server);
          server.serializeAttachment({});
          return new Response(null, { status: 101, webSocket: client });
        }

        return json({ error: 'Not found.' }, 404);
      } catch (error) {
        return json({ error: errorText(error) }, 400);
      }
    });
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      const room = await this.expire(await this.load(), now);
      if (!room) {
        socket.close(4003, 'Room expired');
        return;
      }

      try {
        if (typeof message !== 'string' || message.length > 16_384) throw new Error('Invalid message.');
        const data = JSON.parse(message) as { type?: string; token?: string } & Partial<Command>;
        let playerId = (socket.deserializeAttachment() as Attachment | null)?.playerId;

        if (!playerId) {
          const player = data.type === 'auth' ? room.players.find(candidate => candidate.token === data.token) : undefined;
          if (!player) {
            socket.close(4003, 'Invalid session');
            return;
          }
          playerId = player.id;
          for (const existing of this.ctx.getWebSockets()) {
            if (existing !== socket && (existing.deserializeAttachment() as Attachment | null)?.playerId === playerId) {
              existing.serializeAttachment({});
              existing.close(4000, 'Connected in another tab');
            }
          }
          socket.serializeAttachment({ playerId });
          // A reconnect at/after the grace deadline must not cancel an already-due handover.
          advanceClock(room, now, this.online());
          claimHostIfMissing(room, this.online(), now);
          handleReconnect(room, playerId);
          room.updatedAt = now;
          room.expiresAt = now + ROOM_TTL;
          await this.save(room);
          this.broadcast(room);
          return;
        }

        // Process an expired deadline before accepting a command arriving at the same instant.
        advanceClock(room, now, this.online());
        const online = this.online();
        applyCommand(room, playerId, data as Command, now, online);
        advanceClock(room, now, online);
        await this.save(room);
        this.broadcast(room);
      } catch (error) {
        // advanceClock may have moved the game forward before rejecting a stale command.
        // Persist and broadcast that authoritative transition even when the command is invalid.
        await this.save(room);
        this.broadcast(room);
        this.send(socket, { type: 'error', message: errorText(error) });
      }
    });
  }

  async webSocketClose(socket: WebSocket, _code: number, _reason: string, _clean: boolean): Promise<void> {
    await this.ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      const room = await this.expire(await this.load(), now);
      if (!room) return;
      const playerId = (socket.deserializeAttachment() as Attachment | null)?.playerId;
      const online = this.online(socket);
      if (playerId && !online.has(playerId)) handleDisconnect(room, playerId, now);
      advanceClock(room, now, online);
      room.updatedAt = now;
      await this.save(room);
      this.broadcast(room, socket);
    });
  }

  async webSocketError(socket: WebSocket, _error: unknown): Promise<void> {
    await this.webSocketClose(socket, 1006, '', false);
  }

  async alarm(): Promise<void> {
    await this.ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      const room = await this.expire(await this.load(), now);
      if (!room) return;
      advanceClock(room, now, this.online());
      await this.save(room);
      this.broadcast(room);
    });
  }
}
