// Signaling protocol only: no game commands, state or private player views.
export const PEER_PROTOCOL = 1;
export const PEER_ROOM_TTL = 12 * 60 * 60 * 1000;
export const PEER_MAX_PLAYERS = 30;
export const MAX_PEER_FRAME_BYTES = 128 * 1024;
export const MAX_PACKET_BYTES = 48 * 1024;
export const MAX_RELAY_BATCH = 30;
export interface PeerIdentity { id: string; publicKey: string }
export interface PeerCredentials { code: string; roomId: string; peerId: string; token: string }
export interface SignalDescription { type: 'offer' | 'answer'; sdp: string; attempt: string }
export interface EncryptedPacket { to: string; id: string; iv: string; ciphertext: string }
export type PeerClientMessage =
  | { type: 'auth'; token: string }
  | { type: 'signal'; to: string; description: SignalDescription }
  | { type: 'relay'; packets: EncryptedPacket[] }
  | { type: 'lock' };
export type PeerServerMessage =
  | { type: 'roster'; roomId: string; hostId: string; locked: boolean; peers: PeerIdentity[] }
  | { type: 'signal'; from: string; description: SignalDescription }
  | { type: 'relay'; from: string; packet: EncryptedPacket }
  | { type: 'error'; message: string };
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
export function validPublicKey(value: unknown): value is string {
  // An uncompressed P-256 point is 65 bytes (88 base64 characters).
  return typeof value === 'string' && value.length === 88 && BASE64.test(value);
}
export function validSignal(value: unknown): value is SignalDescription {
  if (!value || typeof value !== 'object') return false;
  const d = value as SignalDescription;
  return (d.type === 'offer' || d.type === 'answer') && typeof d.sdp === 'string' && d.sdp.length <= 32_768 && typeof d.attempt === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(d.attempt);
}
export function validPacket(value: unknown): value is EncryptedPacket {
  if (!value || typeof value !== 'object') return false;
  const p = value as EncryptedPacket;
  return typeof p.to === 'string' && p.to.length <= 64 &&
    typeof p.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(p.id) &&
    typeof p.iv === 'string' && p.iv.length === 16 && BASE64.test(p.iv) &&
    typeof p.ciphertext === 'string' && p.ciphertext.length >= 24 && p.ciphertext.length <= MAX_PACKET_BYTES && BASE64.test(p.ciphertext);
}
