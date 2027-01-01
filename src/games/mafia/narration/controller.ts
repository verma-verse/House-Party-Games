import type { NarrationPackId, PublicEvent } from '../../../../shared/mafia.ts';
import { NARRATION_PACKS } from './packs/index.ts';
import { narrationText } from './scripts.ts';
import type { NarrationContext } from './types.ts';

export function isTimeCriticalPublicEvent(event: PublicEvent): boolean {
  return event.type === 'NIGHT_STARTED' || event.type === 'ROLE_WAKE' || event.type === 'ROLE_SLEEP';
}

let currentSpeechId = 0;
let settleCurrentSpeech: ((completed: boolean) => void) | null = null;

export function speakPublicEvent(
  event: PublicEvent,
  ctx: NarrationContext,
  packId: NarrationPackId = 'classic'
): Promise<boolean> {
  const text = narrationText(event, ctx, packId);
  if (!text) return Promise.resolve(true);
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve(false);

  const pack = NARRATION_PACKS[packId] ?? NARRATION_PACKS.classic;
  const speechId = ++currentSpeechId;

  return new Promise(resolve => {
    settleCurrentSpeech = resolve;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = pack.voice.rate;
    utterance.pitch = pack.voice.pitch;
    utterance.onend = () => settleSpeech(speechId, true);
    utterance.onerror = () => settleSpeech(speechId, false);
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      settleSpeech(speechId, false);
    }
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
