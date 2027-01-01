import { gameForPath, type GameId } from './theme.ts';

export const SITE_TITLE = 'houseparty. — House Party Games';

const gameNames: Record<GameId, string> = {
  'mr-white': 'Mr. White',
  mafia: 'Mafia',
  fishbowl: 'Fishbowl',
  'who-am-i': 'Who Am I?',
};

/** Never include invite codes, player names, words or other room data in tabs. */
export function pageTitleForPath(pathname: string): string {
  const game = gameForPath(pathname);
  if (!game) return SITE_TITLE;
  const gameName = gameNames[game];
  const [, section, subpage] = pathname.toLowerCase().split('/');
  if (section === 'how-to-play') return `How to play ${gameName} | houseparty.`;
  if (subpage === 'room') return `${gameName} · Online room | houseparty.`;
  if (game === 'mr-white' && subpage === 'play') return `${gameName} · Playing | houseparty.`;
  if (game === 'mr-white' && subpage === 'results') return `${gameName} · Results | houseparty.`;
  return `${gameName} | houseparty.`;
}
