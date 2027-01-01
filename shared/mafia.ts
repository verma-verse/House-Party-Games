export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 30;
export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
export const ROOM_TTL = 12 * 60 * 60 * 1000;
export const HOST_RECONNECT_GRACE_MS = 30_000;
export const GAME_START_BUFFER_MS = 4_500;
export const NIGHT_START_BUFFER_MS = 3_000;
export const ROLE_ANNOUNCEMENT_WINDOW_MS = 3_000;
export const ACTION_CONFIRMATION_MS = 3_000;
export const INACTIVE_ROLE_DELAY_MIN_MS = 5_000;
export const INACTIVE_ROLE_DELAY_MAX_MS = 15_000;

export const NARRATION_PACK_IDS = [
  'classic',
  'savage',
  'god',
  'dark_knight',
  'noir',
  'desi',
  'merc',
  'diabolical',
] as const;

export type NarrationPackId = (typeof NARRATION_PACK_IDS)[number];

export const DEFAULT_SETTINGS: GameSettings = {
  mafiaCount: 1,
  includeWitch: false,
  includeSuicideBomber: false,
  nightActionSeconds: 30,
  discussionMinutes: 2,
  restrictConsecutiveTargets: false,
  narrationPack: 'classic',
};

export type CharacterRole =
  | 'MAFIA'
  | 'VILLAGER'
  | 'DOCTOR'
  | 'DETECTIVE'
  | 'WITCH'
  | 'SUICIDE_BOMBER';

export type Faction = 'MAFIA' | 'TOWN' | 'INDEPENDENT';
export type WinContribution = 'MAFIA' | 'NON_MAFIA';
export type AbilityStatus = 'AVAILABLE' | 'USED' | 'NULLIFIED' | 'UNUSED' | 'INACTIVE';
export type GamePhase = 'lobby' | 'night' | 'discussion' | 'game_over';
export type NightStep = 'WITCH' | 'MAFIA' | 'DETECTIVE' | 'DOCTOR';
export type StageStatus = 'starting' | 'opening' | 'announcing' | 'active' | 'confirming' | 'inactive';
export type Winner = 'TOWN' | 'MAFIA';

export interface GameSettings {
  mafiaCount: number;
  includeWitch: boolean;
  includeSuicideBomber: boolean;
  nightActionSeconds: number;
  discussionMinutes: number;
  restrictConsecutiveTargets: boolean;
  narrationPack: NarrationPackId;
}

export interface Player {
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  ready: boolean;
  role: CharacterRole | null;
  /** Formal faction remains distinct from parity contribution; Witch and Bomber are Independent. */
  faction: Faction | null;
  /** How this player's living status contributes to the Town/Mafia parity calculation. */
  winContribution: WinContribution | null;
  /** Current/most recent ability state; reset for active night powers at each new night. */
  abilityStatus: AbilityStatus;
  alive: boolean;
  /** Publicly true only after a Suicide Bomber has revealed themselves by detonating. */
  publiclyRevealed: boolean;
  /** Private result shown only to this player after a Detective turn. */
  investigationResult?: 'MAFIA' | 'NOT_MAFIA' | 'NULLIFIED';
}

export interface NightState {
  number: number;
  step: NightStep;
  status: StageStatus;
  stageStartedAt: number;
  deadline: number | null;
  transitionAt: number | null;
  witchTargetId?: string;
  mafiaVotes: Record<string, string>;
  mafiaTargetId?: string;
  mafiaFinalized: boolean;
  detectiveTargetId?: string;
  doctorTargetId?: string;
}

export interface DiscussionState {
  startedAt: number;
  warningDeadline: number;
  warningSent: boolean;
  /** One current vote per living voter. Missing entries represent abstention. */
  votes: Record<string, string>;
  bomberUsed: boolean;
}

export type PublicEvent =
  | { id: number; at: number; type: 'GAME_STARTED' }
  | { id: number; at: number; type: 'NIGHT_STARTED'; night: number }
  | { id: number; at: number; type: 'ROLE_WAKE'; role: NightStep }
  | { id: number; at: number; type: 'ROLE_SLEEP'; role: NightStep }
  | { id: number; at: number; type: 'MORNING'; eliminatedPlayerName?: string }
  | { id: number; at: number; type: 'DISCUSSION_STARTED' }
  | { id: number; at: number; type: 'DISCUSSION_WARNING' }
  | { id: number; at: number; type: 'NO_ELIMINATION' }
  | { id: number; at: number; type: 'PLAYER_ELIMINATED'; playerId: string; playerName: string; cause: 'NIGHT' | 'VOTE' }
  | { id: number; at: number; type: 'BOMBER_DETONATED'; bomberName: string; targetName: string }
  | { id: number; at: number; type: 'GAME_OVER'; winner: Winner }
  | { id: number; at: number; type: 'HOST_CHANGED'; hostId: string; hostName: string };

export interface Room {
  code: string;
  hostId: string;
  players: Player[];
  phase: GamePhase;
  settings: GameSettings;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  gameId: string;
  nightNumber: number;
  night?: NightState;
  discussion?: DiscussionState;
  winner?: Winner;
  /** Previous selected target for Witch, Mafia team, Detective and Doctor. */
  previousTargets: Partial<Record<NightStep, string>>;
  hostTransferDeadline?: number;
  /** Former hosts stay ordinary players for the rest of this game, including after late reconnect. */
  formerHostIds: string[];
  publicEvents: PublicEvent[];
  nextEventId: number;
}

export type Command =
  | { type: 'READY'; ready: boolean }
  | { type: 'CONFIGURE'; settings: GameSettings }
  | { type: 'START' }
  | { type: 'NIGHT_ACTION'; targetId: string }
  | { type: 'MAFIA_VOTE'; targetId: string }
  | { type: 'FINALIZE_KILL' }
  | { type: 'DISCUSSION_VOTE'; targetId: string | null }
  | { type: 'DETONATE'; targetId: string }
  | { type: 'PROCEED' }
  | { type: 'REMATCH' }
  | { type: 'REMOVE_PLAYER'; playerId: string }
  | { type: 'LEAVE' };

export interface PublicPlayer {
  id: string;
  name: string;
  online: boolean;
  ready: boolean;
  alive: boolean;
  role?: CharacterRole;
}

export interface NightSnapshot {
  number: number;
  step: NightStep;
  status: StageStatus;
  stageStartedAt: number;
  deadline: number | null;
  transitionAt: number | null;
  /** Mafia-only aggregate tally. Never includes individual ballots. */
  mafiaTally?: Array<{ targetId: string; count: number }>;
  canFinalizeKill: boolean;
  myMafiaVote?: string;
  previousTargetId?: string;
}

export interface DiscussionSnapshot {
  startedAt: number;
  warningDeadline: number;
  warningSent: boolean;
  myVote?: string;
  bomberUsed: boolean;
  /** Ballot visibility is intentionally private until resolution for the initial UI. */
}

export interface Snapshot {
  code: string;
  self: string;
  hostId: string;
  players: PublicPlayer[];
  phase: GamePhase;
  settings: GameSettings;
  gameId: string;
  nightNumber: number;
  night?: NightSnapshot;
  discussion?: DiscussionSnapshot;
  myRole?: CharacterRole;
  myFaction?: Faction;
  myWinContribution?: WinContribution;
  myInvestigationResult?: 'MAFIA' | 'NOT_MAFIA' | 'NULLIFIED';
  isHost: boolean;
  readyCount: number;
  canStart: boolean;
  canProceed: boolean;
  canDetonate: boolean;
  /** True only for this player's role card after a game starts. */
  isAlive?: boolean;
  winner?: Winner;
  serverNow: number;
  publicEvents: PublicEvent[];
}

export interface Credentials {
  code: string;
  token: string;
}

export type ServerMessage =
  | { type: 'state'; state: Snapshot }
  | { type: 'error'; message: string };
