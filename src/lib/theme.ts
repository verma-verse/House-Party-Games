export const THEME_STORAGE_KEY = 'houseparty.theme';
export type Theme = 'light' | 'dark';
export const GAME_IDS = ['mr-white', 'mafia', 'fishbowl', 'who-am-i'] as const;
export type GameId = typeof GAME_IDS[number];

export function normalizeTheme(value: unknown): Theme {
  return value === 'dark' ? 'dark' : 'light';
}

export function nextTheme(theme: Theme): Theme {
  return theme === 'light' ? 'dark' : 'light';
}

export function gameForPath(pathname: string): GameId | undefined {
  const [, first, second] = pathname.toLowerCase().split('/');
  const game = first === 'how-to-play' ? second : first;
  return GAME_IDS.find(id => id === game);
}
