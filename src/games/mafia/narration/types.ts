import type { GamePhase, NarrationPackId, NightStep, Winner } from '../../../../shared/mafia.ts';

export interface VoiceProfile {
  rate: number;
  pitch: number;
}

export interface NarrationContext {
  gameId: string | number;
  phase: GamePhase;
  aliveCount: number;
  isEndgame: boolean;
  peacefulNightStreak: number;
  noEliminationStreak: number;
  isFirstBlood: boolean;
  /** Number of prior events in this game that share the same event type (and role/winner/outcome bucket). */
  bucketCounts: Record<string, number>;
}

export type NamedLine = (name: string) => string;

export interface NarrationPack {
  id: NarrationPackId;
  label: string;
  explicit?: boolean;
  voice: VoiceProfile;
  gameStarted: string[];
  nightStarted: {
    first: string[];
    late: string[];
    endgame: string[];
    default: string[];
  };
  roleWake: Record<NightStep, string[]>;
  roleSleep: Record<NightStep, string[]>;
  morningEliminated: {
    firstBlood: NamedLine[];
    endgame: NamedLine[];
    default: NamedLine[];
  };
  morningPeaceful: {
    streak: string[];
    default: string[];
  };
  discussionStarted: {
    endgame: string[];
    default: string[];
  };
  discussionWarning: string[];
  noElimination: {
    streak: string[];
    default: string[];
  };
  voteEliminated: {
    firstBlood: NamedLine[];
    default: NamedLine[];
  };
  hostChangedDay: NamedLine[];
  gameOver: Record<Winner, string[]>;
}
