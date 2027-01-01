export const WHO_MIN_PLAYERS = 2;
export const WHO_MAX_PLAYERS = 30;
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = typeof DIFFICULTIES[number];
export const WHO_TIMERS = [30, 60, 90, 120] as const;
export type WhoSettings = { difficulty: Difficulty; submissionSeconds: number; losers: number };
export const WHO_DEFAULT_SETTINGS: WhoSettings = { difficulty: 'medium', submissionSeconds: 60, losers: 1 };
export interface WhoPlayer { id: string; name: string; token: string; category?: string; word?: string; rank?: number }
export interface WhoTurn { id: number; playerId: string; stage: 'category' | 'submitting' | 'guessing'; deadline: number | null }
export interface WhoRoom {
  code: string; hostId: string; players: WhoPlayer[]; phase: 'lobby' | 'playing' | 'finished'; settings: WhoSettings;
  expiresAt: number; order: string[]; turn?: WhoTurn; turnSequence: number; round: number; gameNumber: number;
  previousWords: string[]; suggestions: Record<string, string[]>; finishedReason?: 'completed' | 'ended';
}
export type WhoPublicPlayer = Omit<WhoPlayer, 'token'> & { online: boolean };
export interface WhoSnapshot {
  code: string; self: string; hostId: string; players: WhoPublicPlayer[]; phase: WhoRoom['phase']; settings: WhoSettings;
  turn?: WhoTurn; submission?: { submitted: number; total: number; selfSubmitted: boolean }; round: number; availableCategories: string[]; gameNumber: number; finishedReason?: WhoRoom['finishedReason']; serverNow: number;
}
export type WhoCommand =
  | { type: 'settings'; settings: WhoSettings }
  | { type: 'kick'; playerId: string }
  | { type: 'start' }
  | { type: 'category'; turnId: number; category: string }
  | { type: 'suggest'; turnId: number; words: string[] }
  | { type: 'next' | 'correct' | 'skip'; turnId: number }
  | { type: 'end'; gameNumber: number }
  | { type: 'replay'; gameNumber: number };
