import { DurableObject } from 'cloudflare:workers';
import { MAX_PEER_FRAME_BYTES, MAX_RELAY_BATCH, PEER_MAX_PLAYERS, PEER_ROOM_TTL, validPacket, validPublicKey, validSignal } from '../shared/peer.ts';
import type { PeerClientMessage, PeerCredentials, PeerIdentity, PeerServerMessage } from '../shared/peer.ts';

interface Member extends PeerIdentity { tokenHash: string }
interface Directory { code: string; roomId: string; hostId: string; expiresAt: number; locked: boolean; peers: Member[] }
interface Attachment { id?: string }
const json = (body: unknown, status = 200) => Response.json(body, { status });
async function hash(token: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))), n => n.toString(16).padStart(2,'0')).join('');
}
async function member(publicKey: unknown) {
  if (!validPublicKey(publicKey)) throw new Error('Invalid peer public key.');
  const bytes = Uint8Array.from(atob(publicKey), c => c.charCodeAt(0));
  await crypto.subtle.importKey('raw', bytes, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const token = crypto.randomUUID() + crypto.randomUUID();
  return { token, entry: { id: crypto.randomUUID(), publicKey, tokenHash: await hash(token) } };
}

/** Rendezvous + opaque relay only. Never stores game state or relayed messages. */
export class PeerSignalingRoom extends DurableObject {
  private async directory(): Promise<Directory | undefined> {
    const directory = await this.ctx.storage.get<Directory>('directory');
    return directory && directory.expiresAt > Date.now() ? directory : undefined;
  }
  private send(socket: WebSocket, message: PeerServerMessage) {
    try { socket.send(JSON.stringify(message)); } catch { /* the peer may have disconnected */ }
  }
  private socketId(socket: WebSocket): string | undefined {
    return (socket.deserializeAttachment() as Attachment | null)?.id;
  }
  private roster(directory: Directory) {
    const roster: PeerServerMessage = { type:'roster', roomId:directory.roomId, hostId:directory.hostId, locked:directory.locked,
      peers:directory.peers.map(({id, publicKey}) => ({id, publicKey})) };
    for (const socket of this.ctx.getWebSockets()) if (directory.peers.some(peer => peer.id === this.socketId(socket))) this.send(socket, roster);
  }
  private forward(to: string, message: PeerServerMessage) {
    for (const socket of this.ctx.getWebSockets()) if (this.socketId(socket) === to) this.send(socket, message);
  }
  async fetch(request: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        const path = new URL(request.url).pathname;
        const directory = await this.directory();
        if (path === '/create' || path === '/join') {
          if (path === '/create' && directory) return json({ error:'Code collision.' },409);
          if (path === '/join' && !directory) return json({ error:'Room not found or expired.' },404);
          if (directory?.locked || (directory?.peers.length ?? 0) >= PEER_MAX_PLAYERS) return json({ error:'Room is locked or full.' },403);
          const raw = await request.text();
          if (raw.length > 1024) return json({error:'Request too large.'},413);
          const body = JSON.parse(raw);
          const { token, entry } = await member(body.publicKey);
          const room: Directory = directory ?? {
            code: body.code, roomId: crypto.randomUUID(), hostId: entry.id, expiresAt: Date.now()+PEER_ROOM_TTL, locked:false, peers:[],
          };
          if (!directory) for (const previous of this.ctx.getWebSockets()) { previous.serializeAttachment({}); previous.close(4003,'Room expired'); }
          room.peers.push(entry);
          await this.ctx.storage.put('directory',room);
          if (!directory) await this.ctx.storage.setAlarm(room.expiresAt);
          this.roster(room);
          return json({code:room.code,roomId:room.roomId,peerId:entry.id,token} satisfies PeerCredentials,201);
        }
        if (!directory) return json({error:'Room not found or expired.'},404);
        if (path === '/socket' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
          if (this.ctx.getWebSockets().length >= 64) return json({error:'Too many connections.'},429);
          const [client,server] = Object.values(new WebSocketPair());
          this.ctx.acceptWebSocket(server);
          server.serializeAttachment({});
          return new Response(null,{status:101,webSocket:client});
        }
        return json({error:'Not found.'},404);
      } catch { return json({error:'Invalid peer request.'},400); }
    });
  }
  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_PEER_FRAME_BYTES) throw new Error('Invalid frame.');
        const directory = await this.directory();
        if (!directory) { socket.close(4003,'Room expired'); return; }
        const message = JSON.parse(raw) as PeerClientMessage;
        let id = this.socketId(socket);
        if (!id) {
          if (message.type !== 'auth' || typeof message.token !== 'string' || message.token.length > 128) { socket.close(4003,'Authentication required'); return; }
          const digest = await hash(message.token);
          const peer = directory.peers.find(p => p.tokenHash === digest);
          if (!peer) { socket.close(4003,'Invalid session'); return; }
          id = peer.id;
          for (const previous of this.ctx.getWebSockets()) if (previous !== socket && this.socketId(previous) === id) {
            previous.serializeAttachment({}); previous.close(4000,'Connected elsewhere');
          }
          socket.serializeAttachment({id});
          this.roster(directory);
          return;
        }
        if (!directory.peers.some(p => p.id === id)) { socket.close(4003,'Invalid session'); return; }
        const allowed = (to: string) => to !== id && directory.peers.some(peer => peer.id === to);
        if (message.type === 'signal' && allowed(message.to) && validSignal(message.description)) {
          this.forward(message.to,{type:'signal',from:id,description:message.description});
        } else if (message.type === 'relay' && Array.isArray(message.packets) && message.packets.length > 0 &&
          message.packets.length <= MAX_RELAY_BATCH && message.packets.every(p => validPacket(p) && allowed(p.to))) {
          for (const p of message.packets) this.forward(p.to,{type:'relay',from:id,packet:p});
        } else if (message.type === 'lock' && id === directory.hostId) {
          directory.locked = true;
          await this.ctx.storage.put('directory',directory);
          this.roster(directory);
        } else {
          throw new Error('Invalid message.');
        }
      } catch { this.send(socket,{type:'error',message:'Invalid signaling or relay message.'}); }
    });
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      for (const socket of this.ctx.getWebSockets()) socket.close(4003,'Room expired');
      await this.ctx.storage.deleteAll();
    });
  }
}
