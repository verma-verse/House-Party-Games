import { ROOM_CODE } from '../shared/fishbowl.ts';
import type { Command, Room, Snapshot } from '../shared/fishbowl.ts';
import * as fishbowl from '../core/games/fishbowl/engine.ts';
import * as who from '../core/games/who-am-i/engine.ts';
import type { WhoRoom, WhoCommand, WhoSnapshot } from '../shared/who-am-i.ts';
import { RoomServer, body, json, errorText } from './room-server.ts';
import { MafiaRoom } from './mafia-room.ts';
import * as mrWhite from '../core/games/mr-white/room-engine.ts';
import type { MrWhiteRoom as RoomState, MrWhiteCommand, MrWhiteSnapshot } from '../shared/mr-white.ts';
import { PeerSignalingRoom } from './peer-signaling.ts';
export { MafiaRoom, PeerSignalingRoom };

interface Env {
  ROOMS: DurableObjectNamespace<FishbowlRoom>;
  WHO_AM_I_ROOMS: DurableObjectNamespace<WhoAmIRoom>;
  MAFIA_ROOMS: DurableObjectNamespace<MafiaRoom>;
  MR_WHITE_ROOMS: DurableObjectNamespace<MrWhiteRoom>;
  PEER_ROOMS: DurableObjectNamespace<PeerSignalingRoom>;
  ALLOWED_ORIGINS: string;
}
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function roomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => alphabet[n % alphabet.length]).join('');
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
      if (url.pathname === '/api/peer/rooms' && request.method === 'POST') {
        const data = await request.text();
        if (data.length > 1024) return cors(json({ error: 'Request too large.' }, 413), request);
        const payload = JSON.parse(data);
        for (let i = 0; i < 5; i++) {
          const code = roomCode();
          const response = await env.PEER_ROOMS.getByName(code).fetch('https://room.internal/create', {
            method: 'POST', body: JSON.stringify({ publicKey: payload.publicKey, code }),
          });
          if (response.status !== 409) return cors(response, request);
        }
        return cors(json({ error: 'Could not allocate a peer room.' }, 503), request);
      }
      const peerRoute = url.pathname.match(/^\/api\/peer\/rooms\/([A-Z2-9]{6})\/(join|socket)$/);
      if (peerRoute && ROOM_CODE.test(peerRoute[1])) {
        const action = peerRoute[2];
        if ((action === 'join' && request.method === 'POST') || (action === 'socket' && request.method === 'GET')) {
          const response = await env.PEER_ROOMS.getByName(peerRoute[1]).fetch(new Request('https://room.internal/' + action, request));
          return cors(response, request);
        }
      }
      const create = url.pathname.match(/^\/api\/(fishbowl|who-am-i|mafia|mr-white)\/rooms$/);
      if (create && request.method === 'POST') {
        const namespace = create[1] === 'who-am-i' ? env.WHO_AM_I_ROOMS : create[1] === 'mafia' ? env.MAFIA_ROOMS : create[1] === 'mr-white' ? env.MR_WHITE_ROOMS : env.ROOMS;
        const payload = await body(request);
        for (let i = 0; i < 5; i++) {
          const code = roomCode();
          const response = await namespace.getByName(code).fetch('https://room.internal/create', { method: 'POST', body: JSON.stringify({ ...payload, code }) });
          if (response.status !== 409) return cors(response, request);
        }
        return cors(json({ error: 'Could not allocate a room. Try again.' }, 503), request);
      }
      const route = url.pathname.match(/^\/api\/(fishbowl|who-am-i|mafia|mr-white)\/rooms\/([A-Z2-9]{6})\/(join|socket)$/);
      if (route && ROOM_CODE.test(route[2])) {
        const action = route[3];
        const namespace = route[1] === 'who-am-i' ? env.WHO_AM_I_ROOMS : route[1] === 'mafia' ? env.MAFIA_ROOMS : route[1] === 'mr-white' ? env.MR_WHITE_ROOMS : env.ROOMS;
        if ((action === 'join' && request.method === 'POST') || (action === 'socket' && request.method === 'GET')) {
          const response = await namespace.getByName(route[2]).fetch(new Request('https://room.internal/' + action, request));
          return cors(response, request);
        }
      }
      return cors(json({ error: 'Not found.' }, 404), request);
    } catch (error) { return cors(json({ error: errorText(error) }, 400), request); }
  },
} satisfies ExportedHandler<Env>;

// Class names and storage keys remain stable for the existing Fishbowl namespace.
export class FishbowlRoom extends RoomServer<Env, Room, Command, Snapshot> {
  protected engine = fishbowl;
}

export class WhoAmIRoom extends RoomServer<Env, WhoRoom, WhoCommand, WhoSnapshot> {
  protected engine = who;
}

export class MrWhiteRoom extends RoomServer<Env, RoomState, MrWhiteCommand, MrWhiteSnapshot> {
  protected engine = mrWhite;
}
