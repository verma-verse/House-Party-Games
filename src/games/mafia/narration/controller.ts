import type { PublicEvent } from '../../../../shared/mafia.ts';
import { narrationText } from './scripts';

/** Uses browser speech synthesis for the first version; callers must gate this to the host device. */
let settleCurrentSpeech: ((completed: boolean) => void) | null = null;

export function speakPublicEvent(event: PublicEvent): Promise<boolean> {
  const text = narrationText(event);
  if (!text) return Promise.resolve(true);
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve(false);

  return new Promise(resolve => {
    settleCurrentSpeech = resolve;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.onend = () => settleSpeech(true);
    utterance.onerror = () => settleSpeech(false);
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      settleSpeech(false);
    }
  });
}

function settleSpeech(completed: boolean): void {
  const settle = settleCurrentSpeech;
  settleCurrentSpeech = null;
  settle?.(completed);
}

export function stopNarration(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  // Some browsers do not fire an error event for a cancelled utterance.
  settleSpeech(false);
}
