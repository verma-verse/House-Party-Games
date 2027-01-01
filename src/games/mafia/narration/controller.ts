import type { PublicEvent } from '../../../../shared/mafia.ts';
import { narrationText } from './scripts';

/** Uses browser speech synthesis for the first version; callers must gate this to the host device. */
export function speakPublicEvent(event: PublicEvent): void {
  const text = narrationText(event);
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

export function stopNarration(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
