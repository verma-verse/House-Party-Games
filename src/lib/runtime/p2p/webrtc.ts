import type { EncryptedPacket, SignalDescription } from '../../../../shared/peer.ts';
import { validPacket } from '../../../../shared/peer.ts';
import type { DirectLink } from './hybrid.ts';

function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(resolve => {
    const done = () => { clearTimeout(timeout); pc.removeEventListener('icegatheringstatechange',changed); resolve(); };
    const changed = () => { if (pc.iceGatheringState === 'complete') done(); };
    const timeout = setTimeout(done,5000);
    pc.addEventListener('icegatheringstatechange',changed);
  });
}

/** Reliable ordered DataChannel; non-trickle LAN ICE, no STUN/TURN billing dependency.
 * The owner retries failed negotiation through signaling with backoff.
 */
export class RtcPeerLink implements DirectLink {
  private readonly pc: RTCPeerConnection;
  private channel?: RTCDataChannel;
  private readonly sendSignal: (description: SignalDescription) => boolean;
  private readonly onPacket: (packet: EncryptedPacket) => void;
  private closed = false;
  readonly attempt: string;
  constructor(initiator: boolean, attempt: string, sendSignal: (description: SignalDescription) => boolean, onPacket: (packet: EncryptedPacket) => void) {
    this.attempt = attempt; this.sendSignal = sendSignal; this.onPacket = onPacket;
    this.pc = new RTCPeerConnection({iceServers:[]});
    this.pc.ondatachannel = event => this.bind(event.channel);
    if (initiator) this.bind(this.pc.createDataChannel('houseparty',{ordered:true}));
  }
  private bind(channel: RTCDataChannel) {
    if (channel.label !== 'houseparty' || this.channel) { channel.close(); return; }
    this.channel = channel;
    channel.onmessage = event => {
      if (typeof event.data !== 'string') return;
      try { const packet = JSON.parse(event.data); if (validPacket(packet)) this.onPacket(packet); } catch { /* malformed data */ }
    };
  }
  get connected(): boolean { return !this.closed && this.channel?.readyState === 'open' && this.pc.connectionState === 'connected'; }
  get failed(): boolean { return this.closed || ['failed','closed','disconnected'].includes(this.pc.connectionState); }
  async offer(restart = false) {
    if (this.closed || this.pc.signalingState !== 'stable') return false;
    await this.pc.setLocalDescription(await this.pc.createOffer({iceRestart:restart}));
    await gathered(this.pc);
    const desc = this.pc.localDescription;
    return !this.closed && !!desc && desc.type === 'offer' && this.sendSignal({type:'offer',sdp:desc.sdp,attempt:this.attempt});
  }
  async signal(description: SignalDescription) {
    if (this.closed || description.attempt !== this.attempt) return;
    if (description.type === 'answer' && this.pc.signalingState !== 'have-local-offer') return;
    if (description.type === 'offer' && this.pc.signalingState !== 'stable') return;
    await this.pc.setRemoteDescription({type:description.type,sdp:description.sdp});
    if (description.type === 'offer') {
      await this.pc.setLocalDescription(await this.pc.createAnswer());
      await gathered(this.pc);
      const desc = this.pc.localDescription;
      if (!this.closed && desc?.type === 'answer') this.sendSignal({type:'answer',sdp:desc.sdp,attempt:this.attempt});
    }
  }
  send(packet: EncryptedPacket): boolean {
    if (!this.connected || !this.channel || this.channel.bufferedAmount > 256*1024) return false;
    try { this.channel.send(JSON.stringify(packet)); return true; } catch { return false; }
  }
  close() {
    this.closed = true; this.channel?.close(); this.pc.close();
  }
}
