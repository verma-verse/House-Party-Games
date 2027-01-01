import { validateSetup } from '../games/mr-white/engine.ts';
import type { GameSession, GameSetup, Phase, Role, WinningSide } from '../games/mr-white/types.ts';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const PROFILE_KEY = 'house-party-games:profile:v2';
export const GAME_KEY = 'house-party-games:mr-white:v1';
export const HISTORY_KEY = 'house-party-games:mr-white:word-history:v1';

export interface Profile {
  knownNames: string[];
  lastSetup: GameSetup | null;
}

export function getStorage(kind: 'local' | 'session'): Store | null {
  try { return kind === 'local' ? window.localStorage : window.sessionStorage; }
  catch { return null; }
}

function read(store: Store | null, key: string): unknown {
  try { return JSON.parse(store?.getItem(key) ?? 'null'); } catch { return null; }
}

function write(store: Store | null, key: string, value: unknown): boolean {
  try {
    if (!store) return false;
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function uniqueNames(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const names = new Map<string, string>();
  for (const name of input) {
    if (typeof name !== 'string') continue;
    const trimmed = name.trim().slice(0, 40);
    if (trimmed) names.set(trimmed.toLowerCase(), trimmed);
  }
  return [...names.values()];
}

function isSetup(value: unknown): value is GameSetup {
  if (!object(value) || !Array.isArray(value.names) || value.names.some((name) => typeof name !== 'string')
    || typeof value.undercoverCount !== 'number' || typeof value.whiteCount !== 'number'
    || !['easy', 'medium', 'hard'].includes(String(value.difficulty)) || typeof value.category !== 'string') return false;
  return validateSetup(value as unknown as GameSetup) === null;
}

export function loadProfile(store: Store | null): Profile {
  const profile = read(store, PROFILE_KEY);
  if (object(profile)) return {
    knownNames: uniqueNames(profile.knownNames),
    lastSetup: isSetup(profile.lastSetup) ? profile.lastSetup : null,
  };
  // One-time compatibility with the original lobby.
  const legacy = read(store, 'house-party-games:v1');
  return { knownNames: uniqueNames(object(legacy) ? legacy.players : []), lastSetup: null };
}

export function saveProfile(store: Store | null, profile: Profile): boolean {
  return write(store, PROFILE_KEY, profile);
}

export function rememberSetup(profile: Profile, setup: GameSetup): Profile {
  return { knownNames: uniqueNames([...profile.knownNames, ...setup.names]), lastSetup: setup };
}

const PHASES: readonly Phase[] = ['handoff', 'revealed', 'speaking', 'discussion', 'guess', 'finished'];
const ROLES: readonly Role[] = ['civilian', 'undercover', 'white'];
const SIDES: readonly (WinningSide | 'none')[] = ['civilians', 'undercover', 'white', 'opposition', 'none'];

export function loadGame(store: Store | null): GameSession | null {
  const value = read(store, GAME_KEY);
  if (!object(value) || value.version !== 1 || !isSetup(value.setup)
    || typeof value.phase !== 'string' || !PHASES.includes(value.phase as Phase)
    || typeof value.pairId !== 'string' || !value.pairId
    || typeof value.category !== 'string'
    || typeof value.civilianWord !== 'string' || typeof value.undercoverWord !== 'string'
    || !value.civilianWord || !value.undercoverWord
    || !Array.isArray(value.players) || value.players.length !== value.setup.names.length
    || !Number.isInteger(value.revealIndex) || (value.revealIndex as number) < 0 || (value.revealIndex as number) >= value.players.length
    || !Number.isInteger(value.round) || (value.round as number) < 0
    || !Array.isArray(value.speakingOrder) || !Number.isInteger(value.speakerIndex)) return null;

  const players = value.players;
  if (players.some((player, index) => !object(player) || typeof player.id !== 'string'
    || player.name !== (value.setup as GameSetup).names[index] || !ROLES.includes(player.role as Role)
    || typeof player.eliminated !== 'boolean')) return null;

  const ids = new Set(players.map((player) => player.id));
  if (ids.size !== players.length || players.filter(player => player.role === 'white').length !== value.setup.whiteCount
    || players.filter(player => player.role === 'undercover').length !== value.setup.undercoverCount
    || new Set(value.speakingOrder).size !== value.speakingOrder.length
    || value.speakingOrder.some(id => !ids.has(id))
    || (value.speakerIndex as number) < 0) return null;

  if (value.phase === 'speaking' && ((value.speakerIndex as number) >= value.speakingOrder.length
    || value.speakingOrder.length === 0)) return null;
  if (value.phase === 'guess' && !players.some(player => player.id === value.guesserId && player.role === 'white' && player.eliminated)) return null;
  if (value.phase === 'finished' && (!object(value.result) || !SIDES.includes(value.result.side as WinningSide | 'none')
    || !['parity', 'eliminations', 'correct-guess', 'abandoned'].includes(String(value.result.reason))
    || (value.result.side === 'none') !== (value.result.reason === 'abandoned'))) return null;
  if (value.phase !== 'finished' && value.result !== null) return null;

  return value as unknown as GameSession;
}

export function saveGame(store: Store | null, game: GameSession): boolean {
  return write(store, GAME_KEY, game);
}

export function loadWordHistory(store: Store | null): string[] {
  const value = read(store, HISTORY_KEY);
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
}

export function saveWordHistory(store: Store | null, ids: string[]): boolean {
  return write(store, HISTORY_KEY, ids);
}
