import type { PublicEvent } from '../../../../shared/mafia.ts';
import { narrationText } from './scripts.ts';

export function isTimeCriticalPublicEvent(event: PublicEvent): boolean {
  return event.type === 'NIGHT_STARTED' || event.type === 'ROLE_WAKE' || event.type === 'ROLE_SLEEP';
}

let currentSpeechId = 0;
let settleCurrentSpeech: ((completed: boolean) => void) | null = null;

export function speakPublicEvent(event: PublicEvent): Promise<boolean> {
  const text = narrationText(event);
  if (!text) return Promise.resolve(true);
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve(false);
  const speechId = ++currentSpeechId;
  return new Promise(resolve => {
    settleCurrentSpeech = resolve;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.onend = () => settleSpeech(speechId, true);
    utterance.onerror = () => settleSpeech(speechId, false);
    try { window.speechSynthesis.speak(utterance); }
    catch { settleSpeech(speechId, false); }
  });
}
function settleSpeech(speechId: number, completed: boolean): void {
  if (speechId !== currentSpeechId) return;
  const settle = settleCurrentSpeech;
  settleCurrentSpeech = null;
  settle?.(completed);
}
export function stopNarration(): void {
  currentSpeechId += 1;
  const settle = settleCurrentSpeech;
  settleCurrentSpeech = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  settle?.(false);
}
