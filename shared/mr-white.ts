import type { Difficulty, GameSession, Result, Role } from '../core/games/mr-white/types.ts';

export type MrWhiteSettings = { undercoverCount: number; whiteCount: number; difficulty: Difficulty; category: string };
export const ROOM_DEFAULT_SETTINGS: MrWhiteSettings = { undercoverCount: 1, whiteCount: 0, difficulty: 'easy', category: 'all' };
export type MrWhitePhase = 'lobby' | 'ready' | 'speaking' | 'discussion' | 'voting' | 'guess' | 'finished';
export interface MrWhitePlayer { id: string; name: string; token: string }
export interface VoteResult { eliminatedId?: string; tied: boolean; counts: Record<string, number> }
export interface MrWhiteRoom {
  code: string; hostId: string; players: MrWhitePlayer[]; expiresAt: number;
  phase: MrWhitePhase; settings: MrWhiteSettings; game: GameSession | null;
  step: number; ready: string[]; ballots: Record<string, string>; voteResult?: VoteResult;
  history: string[]; spokenCount: number;
}
export interface MrWhiteSnapshot {
  code: string; self: string; hostId: string; phase: MrWhitePhase; settings: MrWhiteSettings;
  serverNow: number; step: number; round: number;
  players: Array<{id: string; name: string; online: boolean; eliminated: boolean; ready: boolean}>;
  // Only the recipient's word is visible before game over. null means Mr. White.
  myWord?: string | null; speakerId?: string; speakerNumber?: number; speakerTotal?: number; guesserId?: string;
  voting?: { cast: number; total: number; selfVoted: boolean };
  voteResult?: VoteResult;
  result?: Result; revealed?: Array<{id: string; name: string; role: Role; word: string | null; eliminated: boolean}>;
}
export type MrWhiteCommand =
  | { type: 'settings'; settings: MrWhiteSettings; step: number }
  | { type: 'kick' | 'eliminate' | 'vote'; targetId: string; step: number }
  | { type: 'judge'; correct: boolean; step: number }
  | { type: 'start' | 'ready' | 'start-round' | 'next' | 'skip' | 'open-vote' | 'cancel-vote' | 'next-round' | 'end' | 'replay'; step: number };
