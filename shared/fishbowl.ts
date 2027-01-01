export const MODES = ['description', 'password', 'charades'] as const;
export type Mode = typeof MODES[number];
export type Team = 'blue' | 'green';
export type Phase = 'lobby' | 'submission' | 'teams' | 'playing' | 'finished';
export interface Settings { cardsPerPlayer: number; turnSeconds: number; modes: Mode[] }
export interface Player { id: string; name: string; token: string; team?: Team; cards?: string[] }
export interface Card { id: string; text: string }
export interface Turn { id: number; actorId: string; team: Team; mode: Mode; deadline: number | null; cardId?: string; offlineUntil?: number }
export interface Room {
  code: string; hostId: string; players: Player[]; phase: Phase; settings: Settings; expiresAt: number;
  scores: Record<Team, number>; deck: Card[]; turn?: Turn; rotation: Record<Team, string[]>;
  winner?: Team | 'draw';
}
export interface PublicPlayer { id: string; name: string; online: boolean; submitted: boolean; team?: Team }
export interface Snapshot {
  code: string; self: string; hostId: string; players: PublicPlayer[]; phase: Phase; settings: Settings;
  scores: Record<Team, number>; cardsRemaining: number; turn?: Omit<Turn, 'cardId' | 'offlineUntil'>;
  prompt?: Card; winner?: Team | 'draw'; serverNow: number;
}
export type Command =
  | { type: 'settings'; settings: Settings }
  | { type: 'kick'; playerId: string }
  | { type: 'start' }
  | { type: 'submit'; cards: string[] }
  | { type: 'shuffle' }
  | { type: 'move'; playerId: string }
  | { type: 'swap'; first: string; second: string }
  | { type: 'play' }
  | { type: 'ready'; turnId: number }
  | { type: 'correct' | 'pass'; turnId: number; cardId: string }
  | { type: 'end' };
export type ServerMessage = { type: 'state'; state: Snapshot } | { type: 'error'; message: string };
export interface Credentials { code: string; token: string }
export const DEFAULT_SETTINGS: Settings = { cardsPerPlayer: 3, turnSeconds: 60, modes: [...MODES] };
export const ROOM_TTL = 12 * 60 * 60 * 1000;
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 30;
export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
export const MODE_LABEL: Record<Mode, string> = { description: 'Description', password: 'Password', charades: 'Charades' };
