import { MAX_PEER_FRAME_BYTES, MAX_RELAY_BATCH } from '../../../../shared/peer.ts';
import type { EncryptedPacket, PeerIdentity } from '../../../../shared/peer.ts';
import { pairKey, seal, unseal } from './crypto.ts';
import type { PeerKeys } from './crypto.ts';

export interface DirectLink { send(packet: EncryptedPacket): boolean; close(): void }
export type RelaySend = (packets: EncryptedPacket[]) => boolean;
export interface Delivery { to: string; payload: unknown; id?: string }

/** One authenticated and encrypted message protocol over both paths.
 * Transport acceptance is not a delivery or consensus acknowledgement.
 */
export class HybridTransport {
  private readonly self: string;
  private readonly roomId: string;
  private readonly keys: PeerKeys;
  private readonly relay: RelaySend;
  private readonly onMessage: (from: string, message: unknown) => void;
  private readonly known = new Map<string, { publicKey: string; key: Promise<CryptoKey> }>();
  private readonly links = new Map<string, DirectLink>();
  private readonly seen = new Map<string, Set<string>>();

  constructor(self: string, roomId: string, keys: PeerKeys, relay: RelaySend, onMessage: (from: string, message: unknown) => void) {
    this.self = self; this.roomId = roomId; this.keys = keys; this.relay = relay; this.onMessage = onMessage;
  }
  register(peer: PeerIdentity) {
    if (peer.id === this.self) return;
    const existing = this.known.get(peer.id);
    if (existing) {
      if (existing.publicKey !== peer.publicKey) throw new Error('Peer key changed; refusing connection.');
      return;
    }
    const key = pairKey(this.keys,peer.publicKey,this.roomId,this.self,peer.id);
    void key.catch(() => undefined); // Fail closed when an invalid public key is used.
    this.known.set(peer.id,{publicKey:peer.publicKey,key});
  }
  direct(peer: string, link: DirectLink) {
    this.links.get(peer)?.close();
    this.links.set(peer,link);
  }
  removeDirect(peer: string) { this.links.get(peer)?.close(); this.links.delete(peer); }
  async sendBatch(deliveries: Delivery[]): Promise<{ direct: number; relay: number; failed: string[] }> {
    const result = {direct:0,relay:0,failed:[] as string[]};
    let batch: EncryptedPacket[] = [];
    const flush = () => {
      if (!batch.length) return;
      if (this.relay(batch)) result.relay += batch.length;
      else result.failed.push(...batch.map(p => p.to));
      batch = [];
    };
    for (const delivery of deliveries) {
      const peer = this.known.get(delivery.to);
      if (!peer) { result.failed.push(delivery.to); continue; }
      const key = await peer.key;
      const packet = await seal(key,this.roomId,this.self,delivery.to,delivery.id ?? crypto.randomUUID(),delivery.payload);
      if (this.links.get(delivery.to)?.send(packet)) { result.direct++; continue; }
      const candidate = [...batch,packet];
      if (candidate.length > MAX_RELAY_BATCH || new TextEncoder().encode(JSON.stringify({type:'relay',packets:candidate})).length > MAX_PEER_FRAME_BYTES) flush();
      batch.push(packet);
    }
    flush();
    return result;
  }
  async receive(from: string, packet: EncryptedPacket): Promise<boolean> {
    const peer = this.known.get(from);
    if (!peer) return false;
    const payload = await unseal(await peer.key,this.roomId,from,this.self,packet);
    // Deduplicate only after authentication. Runtime command IDs/log indices still guard old replays.
    const seen = this.seen.get(from) ?? new Set<string>();
    if (seen.has(packet.id)) return false;
    seen.add(packet.id);
    if (seen.size > 2048) seen.delete(seen.values().next().value!);
    this.seen.set(from,seen);
    this.onMessage(from,payload);
    return true;
  }
  close() {
    for (const link of this.links.values()) link.close();
    this.links.clear();
  }
}
