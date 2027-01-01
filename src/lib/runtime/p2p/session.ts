import type { PeerClientMessage, PeerCredentials, PeerIdentity, PeerServerMessage, SignalDescription } from '../../../../shared/peer.ts';
import { createPeerKeys } from './crypto.ts';
import type { PeerKeys } from './crypto.ts';
import { HybridTransport } from './hybrid.ts';
import { RtcPeerLink } from './webrtc.ts';

interface SessionCallbacks {
  roster: (peers: PeerIdentity[], hostId: string, locked: boolean) => void;
  message: (from: string, payload: unknown) => void;
  error: (message: string) => void;
}

/** Experimental browser-session entrypoint. The room runtime chooses the topology.
 * Signaling loss does not close working DataChannels. Renegotiate on return with bounded backoff.
 */
export class PeerSession {
  readonly credentials: PeerCredentials;
  readonly transport: HybridTransport;
  private readonly root: string;
  private readonly callbacks: SessionCallbacks;
  private socket?: WebSocket;
  private authenticated = false;
  private closed = false;
  private retry?: ReturnType<typeof setTimeout>;
  private timer?: ReturnType<typeof setInterval>;
  private failures = 0;
  private roster = new Map<string, PeerIdentity>();
  private desired = new Set<string>();
  private links = new Map<string, { link: RtcPeerLink; retryAt: number; delay: number }>();
  private constructor(root: string, credentials: PeerCredentials, keys: PeerKeys, callbacks: SessionCallbacks) {
    this.root = root; this.credentials = credentials; this.callbacks = callbacks;
    this.transport = new HybridTransport(credentials.peerId,credentials.roomId,keys,packets => this.send({type:'relay',packets}),callbacks.message);
  }
  static async enter(base: string, callbacks: SessionCallbacks, code?: string): Promise<PeerSession> {
    const keys = await createPeerKeys();
    const root = base.replace(/\/$/,'') + '/api/peer/rooms';
    const response = await fetch(root+(code ? '/'+code+'/join' : ''),{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({publicKey:keys.publicKey}),
    });
    const credentials = await response.json();
    if (!response.ok) throw new Error(credentials.error || 'Peer signaling unavailable.');
    const session = new PeerSession(root,credentials,keys,callbacks);
    session.connect();
    session.timer = setInterval(() => session.tryLinks(),1000);
    return session;
  }
  // The higher-level room runtime decides which peers are voters and which links are needed.
  selectPeers(ids: Iterable<string>) {
    this.desired = new Set([...ids].filter(id=>id!==this.credentials.peerId));
    for (const id of this.links.keys()) if (!this.desired.has(id)) {
      this.transport.removeDirect(id); this.links.delete(id);
    }
    this.tryLinks();
  }
  lockLobby(): boolean { return this.send({type:'lock'}); }
  private send(message: PeerClientMessage): boolean {
    if (!this.authenticated || this.socket?.readyState !== WebSocket.OPEN || this.socket.bufferedAmount > 512*1024) return false;
    try { this.socket.send(JSON.stringify(message)); return true; } catch { return false; }
  }
  private connect() {
    if (this.closed) return;
    this.authenticated = false;
    const url = new URL(this.root+'/'+this.credentials.code+'/socket');
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.onopen = () => {
      if (!this.closed && this.socket === socket) socket.send(JSON.stringify({type:'auth',token:this.credentials.token}));
    };
    socket.onmessage = event => {
      if (this.closed || this.socket !== socket) return;
      let message: PeerServerMessage;
      try { message = JSON.parse(event.data); } catch { return; }
      void this.receive(message).catch(() => this.callbacks.error('Invalid peer message.'));
    };
    socket.onclose = event => {
      if (this.closed || this.socket !== socket) return;
      this.authenticated = false;
      if (event.code === 4000 || event.code === 4003) { this.callbacks.error(event.reason || 'Signaling session ended.'); return; }
      this.retry = setTimeout(()=>this.connect(),Math.min(1000*2**this.failures++,10000));
    };
  }
  private link(id: string, initiator: boolean, attempt: string, delay: number) {
    const link = new RtcPeerLink(initiator,attempt,description=>this.send({type:'signal',to:id,description}),
      packet=>{void this.transport.receive(id,packet).catch(()=>this.callbacks.error('Invalid encrypted peer packet.'));});
    this.transport.direct(id,link);
    this.links.set(id,{link,retryAt:Date.now()+delay,delay});
    return link;
  }
  private tryLinks() {
    if (!this.authenticated || this.closed) return;
    for (const id of this.desired) {
      if (!this.roster.has(id) || this.credentials.peerId > id) continue; // deterministic offerer, avoids glare
      const existing = this.links.get(id);
      if (existing?.link.connected) { existing.delay=10_000; existing.retryAt=Date.now()+10_000; continue; }
      if (existing && Date.now()<existing.retryAt) continue;
      const delay = existing ? Math.min(existing.delay*2,60_000) : 10_000;
      const link = this.link(id,true,crypto.randomUUID(),delay);
      // An old negotiation may be irrecoverable after changing networks. Replace it, keep relay live.
      void link.offer().catch(()=>undefined);
    }
  }
  private async signal(from: string, description: SignalDescription) {
    if (!this.desired.has(from) || !this.roster.has(from)) return;
    const existing = this.links.get(from);
    if (description.type === 'offer' && from < this.credentials.peerId) {
      const link = existing?.link.attempt === description.attempt ? existing.link : this.link(from,false,description.attempt,10_000);
      await link.signal(description);
    } else if (description.type === 'answer' && existing?.link.attempt === description.attempt) {
      await existing.link.signal(description);
    }
  }
  private async receive(message: PeerServerMessage) {
    if (message.type === 'roster') {
      if (message.roomId !== this.credentials.roomId) throw new Error('Wrong room.');
      for (const peer of message.peers) { this.transport.register(peer); this.roster.set(peer.id,peer); }
      this.authenticated = true; this.failures = 0;
      this.callbacks.roster(message.peers,message.hostId,message.locked);
      this.tryLinks();
    } else if (message.type === 'signal') await this.signal(message.from,message.description);
    else if (message.type === 'relay') await this.transport.receive(message.from,message.packet);
    else if (message.type === 'error') this.callbacks.error(message.message);
  }
  close() {
    this.closed = true; clearTimeout(this.retry); clearInterval(this.timer);
    this.transport.close(); this.links.clear(); this.socket?.close();
  }
}
