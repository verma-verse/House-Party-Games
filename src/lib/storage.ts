export const STORAGE_KEY = 'house-party-games:v1';

export interface PartyState {
  players: string[];
  rules: Record<string, string>;
}

type LocalStore = Pick<Storage, 'getItem' | 'setItem'>;
export const defaultState = (): PartyState => ({ players: [], rules: {} });

export function loadState(storage: LocalStore | null): PartyState {
  try {
    if (!storage) return defaultState();
    const value: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return defaultState();

    const record = value as Partial<PartyState>;
    const names = Array.isArray(record.players) ? record.players : [];
    const seen = new Set<string>();
    const players = names.flatMap((name) => {
      if (typeof name !== 'string') return [];
      const trimmed = name.trim().slice(0, 40);
      const key = trimmed.toLowerCase();
      if (!trimmed || seen.has(key)) return [];
      seen.add(key);
      return [trimmed];
    });
    const rules = record.rules && typeof record.rules === 'object' && !Array.isArray(record.rules)
      ? Object.fromEntries(Object.entries(record.rules).filter(([, rule]) => typeof rule === 'string'))
      : {};
    return { players, rules };
  } catch {
    return defaultState();
  }
}

export function saveState(storage: LocalStore | null, state: PartyState): boolean {
  try {
    if (!storage) return false;
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function getBrowserStorage(): LocalStore | null {
  try { return window.localStorage; } catch { return null; }
}
