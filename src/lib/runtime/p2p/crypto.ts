import { MAX_PACKET_BYTES, validPacket } from '../../../../shared/peer.ts';
import type { EncryptedPacket } from '../../../../shared/peer.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const encode = (bytes: Uint8Array) => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
const decode = (text: string) => Uint8Array.from(atob(text), character => character.charCodeAt(0));
export interface PeerKeys { publicKey: string; privateKey: CryptoKey }

export async function createPeerKeys(): Promise<PeerKeys> {
  const keys = await crypto.subtle.generateKey({ name:'ECDH', namedCurve:'P-256' }, false, ['deriveBits']);
  return { privateKey:keys.privateKey, publicKey:encode(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))) };
}

export async function pairKey(keys: PeerKeys, remotePublicKey: string, roomId: string, local: string, remote: string): Promise<CryptoKey> {
  const publicKey = await crypto.subtle.importKey('raw',decode(remotePublicKey),{name:'ECDH',namedCurve:'P-256'},false,[]);
  const secret = await crypto.subtle.deriveBits({name:'ECDH',public:publicKey},keys.privateKey,256);
  const material = await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({
    name:'HKDF',hash:'SHA-256',salt:encoder.encode(roomId),info:encoder.encode(JSON.stringify(['houseparty-peer-v1', ...[local, remote].sort()])),
  },material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function aad(room: string, from: string, to: string, id: string) {
  return encoder.encode(JSON.stringify(['houseparty-peer-v1',room,from,to,id]));
}
export async function seal(key: CryptoKey, room: string, from: string, to: string, id: string, payload: unknown): Promise<EncryptedPacket> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = encoder.encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(room,from,to,id)},key,data);
  const packet = {to,id,iv:encode(iv),ciphertext:encode(new Uint8Array(encrypted))};
  if (packet.ciphertext.length > MAX_PACKET_BYTES || !validPacket(packet)) throw new Error('Peer message exceeds protocol limits.');
  return packet;
}
export async function unseal(key: CryptoKey, room: string, from: string, to: string, packet: EncryptedPacket): Promise<unknown> {
  if (!validPacket(packet) || packet.to !== to) throw new Error('Invalid packet recipient.');
  const plaintext = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(packet.iv),additionalData:aad(room,from,to,packet.id)},key,decode(packet.ciphertext));
  return JSON.parse(decoder.decode(plaintext));
}
