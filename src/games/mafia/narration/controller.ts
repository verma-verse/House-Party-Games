import type { PublicEvent } from '../../../../shared/mafia.ts';
import { narrationText } from './scripts';

/** Uses browser speech synthesis for the first version; callers must gate this to the host device. */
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
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      settleSpeech(speechId, false);
    }
  });
}

function settleSpeech(speechId: number, completed: boolean): void {
  // Ignore late browser events from an utterance that was already cancelled.
  if (speechId !== currentSpeechId) return;
  const settle = settleCurrentSpeech;
  settleCurrentSpeech = null;
  settle?.(completed);
}

export function stopNarration(): void {
  // Invalidate the previous utterance before cancelling it; some browsers emit a
  // delayed onerror event after cancel(), which must not settle a newer prompt.
  currentSpeechId += 1;
  const settle = settleCurrentSpeech;
  settleCurrentSpeech = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  // Some browsers do not fire an error event for a cancelled utterance.
  settle?.(false);
}
