export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export type Role = 'civilian' | 'undercover' | 'white';

export interface WordPair {
  id: string;
  difficulty: Difficulty;
  category: string;
  words: readonly [string, string];
}

export interface GameSetup {
  names: string[];
  undercoverCount: number;
  whiteCount: number;
  difficulty: Difficulty;
  category: string;
}

export interface Player {
  id: string;
  name: string;
  role: Role;
  eliminated: boolean;
}

export type Phase = 'handoff' | 'revealed' | 'speaking' | 'discussion' | 'guess' | 'finished';
export type WinningSide = 'civilians' | 'undercover' | 'white' | 'opposition';
export interface Result {
  side: WinningSide | 'none';
  reason: 'eliminations' | 'parity' | 'correct-guess' | 'abandoned';
  guesserId?: string;
}

export interface GameSession {
  version: 1;
  setup: GameSetup;
  pairId: string;
  category: string;
  civilianWord: string;
  undercoverWord: string;
  players: Player[];
  revealIndex: number;
  phase: Phase;
  round: number;
  speakingOrder: string[];
  speakerIndex: number;
  guesserId: string | null;
  result: Result | null;
}
