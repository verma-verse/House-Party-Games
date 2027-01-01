import { DurableObject } from 'cloudflare:workers';
import { ROOM_CODE } from '../shared/fishbowl.ts';
import type { Command, Room, ServerMessage } from '../shared/fishbowl.ts';
import { advanceClock, applyCommand, createRoom, joinRoom, nextAlarm, project, requireRule } from './engine.ts';

interface Env { ROOMS: DurableObjectNamespace<FishbowlRoom>; ALLOWED_ORIGINS: string }
interface Attachment { playerId?: string }
const json = (data: unknown, status = 200) => Response.json(data, { status });
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.';
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function roomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => alphabet[n % alphabet.length]).join('');
}
async function body(request: Request) {
  const data = await request.text();
  requireRule(data.length <= 16_384, 'Request is too large.');
  return JSON.parse(data) as { name?: unknown };
}
function originAllowed(request: Request, env: Env) {
  const origin = request.headers.get('Origin');
  return !origin || env.ALLOWED_ORIGINS.split(',').map(s => s.trim()).includes(origin);
}
function cors(response: Response, request: Request) {
  if (response.status === 101) return response;
  const headers = new Headers(response.headers);
  const origin = request.headers.get('Origin');
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  headers.set('Cache-Control', 'no-store');
  headers.set('Vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!originAllowed(request, env)) return json({ error: 'Origin is not allowed.' }, 403);
    if (request.method === 'OPTIONS') return cors(new Response(null, { status: 204 }), request);
    try {
      if (url.pathname === '/api/fishbowl/rooms' && request.method === 'POST') {
        const payload = await body(request);
        for (let i = 0; i < 5; i++) {
          const code = roomCode();
          const response = await env.ROOMS.getByName(code).fetch('https://room.internal/create', { method: 'POST', body: JSON.stringify({ ...payload, code }) });
          if (response.status !== 409) return cors(response, request);
        }
        return cors(json({ error: 'Could not allocate a room. Try again.' }, 503), request);
      }
      const route = url.pathname.match(/^\/api\/fishbowl\/rooms\/([A-Z2-9]{6})\/(join|socket)$/);
      if (route && ROOM_CODE.test(route[1])) {
        const action = route[2];
        if ((action === 'join' && request.method === 'POST') || (action === 'socket' && request.method === 'GET')) {
          const response = await env.ROOMS.getByName(route[1]).fetch(new Request('https://room.internal/' + action, request));
          return cors(response, request);
        }
      }
      return cors(json({ error: 'Not found.' }, 404), request);
    } catch (error) { return cors(json({ error: errorText(error) }, 400), request); }
  },
} satisfies ExportedHandler<Env>;

export class FishbowlRoom extends DurableObject<Env> {
  private async load(): Promise<Room | undefined> { return this.ctx.storage.get<Room>('room'); }
  private async save(room: Room) {
    await this.ctx.storage.put('room', room);
    const alarm = nextAlarm(room);
    if (await this.ctx.storage.getAlarm() !== alarm) await this.ctx.storage.setAlarm(alarm);
  }
  private online(exclude?: WebSocket): Set<string> {
    return new Set(this.ctx.getWebSockets().filter(s => s !== exclude && s.readyState === 1).flatMap(socket => {
      const id = (socket.deserializeAttachment() as Attachment | null)?.playerId;
      return id ? [id] : [];
    }));
  }
  private send(socket: WebSocket, message: ServerMessage) {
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
      } else this.send(socket, { type: 'state', state: project(room, id, online, Date.now()) });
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
          const created = createRoom(payload.code, payload.name, now);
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
          const player = joinRoom(room, payload.name, now);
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
          if (advanceClock(room, now, this.online())) await this.save(room);
          this.broadcast(room);
          return;
        }
        if (advanceClock(room, now, this.online())) { await this.save(room); this.broadcast(room); }
        applyCommand(room, playerId!, data as Command, now, this.online());
        advanceClock(room, now, this.online());
        await this.save(room);
        this.broadcast(room);
      } catch (error) { this.send(socket, { type: 'error', message: errorText(error) }); }
    });
  }
  async webSocketClose(socket: WebSocket, _code: number, _reason: string, _clean: boolean) {
    await this.ctx.blockConcurrencyWhile(async () => {
      const room = await this.expire(await this.load(), Date.now());
      if (!room) return;
      if (advanceClock(room, Date.now(), this.online(socket))) await this.save(room);
      this.broadcast(room, socket);
    });
  }
  async webSocketError(socket: WebSocket, _error: unknown) { await this.webSocketClose(socket, 1006, '', false); }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const room = await this.expire(await this.load(), Date.now());
      if (!room) return;
      advanceClock(room, Date.now(), this.online());
      await this.save(room);
      this.broadcast(room);
    });
  }
}
