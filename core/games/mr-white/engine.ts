import type { GameSession, GameSetup, Player, Result, Role, WordPair } from './types.ts';
import { availablePairs } from './words.ts';

export type Random = () => number;
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 30;

export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function validateSetup(setup: GameSetup): string | null {
  const { names, undercoverCount, whiteCount, category, difficulty } = setup;
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) return 'Choose 3 to 30 players.';
  if (names.some((name) => !name.trim() || name.trim().length > 40)) return 'Enter a name (up to 40 characters) for every player.';
  if (new Set(names.map((name) => name.trim().toLowerCase())).size !== names.length) return 'Every player needs a unique name.';
  if (!Number.isInteger(undercoverCount) || !Number.isInteger(whiteCount) || undercoverCount < 0 || whiteCount < 0) return 'Role counts must be non-negative whole numbers.';
  const opposing = undercoverCount + whiteCount;
  if (opposing === 0) return 'Add at least one Undercover or Mr. White.';
  if (opposing >= names.length - opposing) return 'Undercover + Mr. White must be fewer than Civilians.';
  if (!availablePairs(difficulty, category).length) return 'Choose a valid difficulty and category.';
  return null;
}

export function choosePair(
  setup: GameSetup,
  seenPairIds: readonly string[],
  random: Random = Math.random,
): { pair: WordPair; seenPairIds: string[] } {
  const eligible = availablePairs(setup.difficulty, setup.category);
  if (!eligible.length) throw new Error('No eligible word pairs.');
  const used = new Set(seenPairIds);
  let unseen: readonly WordPair[] = eligible.filter((pair) => !used.has(pair.id));
  if (unseen.length === 0) {
    // Recycle only the exhausted pool; preserve history for other categories.
    for (const pair of eligible) used.delete(pair.id);
    if (eligible.length > 1) {
      const last = [...seenPairIds].reverse().find((id) => eligible.some((pair) => pair.id === id));
      unseen = eligible.filter((pair) => pair.id !== last);
    } else {
      unseen = eligible;
    }
  }
  const pair = unseen[Math.floor(random() * unseen.length)];
  used.add(pair.id);
  return { pair, seenPairIds: [...used] };
}

export function createGame(setup: GameSetup, pair: WordPair, random: Random = Math.random): GameSession {
  const issue = validateSetup(setup);
  if (issue) throw new Error(issue);
  const cleanSetup = { ...setup, names: setup.names.map((name) => name.trim()) };
  const civilianCount = setup.names.length - setup.undercoverCount - setup.whiteCount;
  const roles = shuffle<Role>([
    ...Array<Role>(civilianCount).fill('civilian'),
    ...Array<Role>(setup.undercoverCount).fill('undercover'),
    ...Array<Role>(setup.whiteCount).fill('white'),
  ], random);
  const words = random() < 0.5 ? pair.words : [pair.words[1], pair.words[0]] as const;
  return {
    version: 1,
    setup: cleanSetup,
    pairId: pair.id,
    category: pair.category,
    civilianWord: words[0],
    undercoverWord: words[1],
    players: cleanSetup.names.map((name, i) => ({ id: 'player-' + (i + 1), name, role: roles[i], eliminated: false })),
    revealIndex: 0,
    phase: 'handoff',
    round: 0,
    speakingOrder: [],
    speakerIndex: 0,
    guesserId: null,
    result: null,
  };
}

export function wordFor(session: GameSession, player: Player): string | null {
  return player.role === 'white' ? null : player.role === 'civilian' ? session.civilianWord : session.undercoverWord;
}

export function revealWord(session: GameSession): GameSession {
  if (session.phase !== 'handoff') return session;
  return { ...session, phase: 'revealed' };
}

export function speakingOrder(players: readonly Player[], random: Random = Math.random): string[] {
  const eligible = players.filter((player) => !player.eliminated);
  const firstCandidates = eligible.filter((player) => player.role !== 'white');
  if (firstCandidates.length === 0) return [];
  const first = firstCandidates[Math.floor(random() * firstCandidates.length)];
  return [first.id, ...shuffle(eligible.filter((player) => player.id !== first.id), random).map((player) => player.id)];
}

export function beginRound(session: GameSession, random: Random): GameSession {
  const order = speakingOrder(session.players, random);
  return { ...session, phase: 'speaking', round: session.round + 1, speakingOrder: order, speakerIndex: 0 };
}

export function hideAndPass(session: GameSession, random: Random = Math.random): GameSession {
  if (session.phase !== 'revealed') return session;
  if (session.revealIndex + 1 === session.players.length) return beginRound(session, random);
  return { ...session, revealIndex: session.revealIndex + 1, phase: 'handoff' };
}

export function nextSpeaker(session: GameSession): GameSession {
  if (session.phase !== 'speaking') return session;
  if (session.speakerIndex + 1 === session.speakingOrder.length) return { ...session, phase: 'discussion' };
  return { ...session, speakerIndex: session.speakerIndex + 1 };
}

export function nextRound(session: GameSession, random: Random = Math.random): GameSession {
  if (session.phase !== 'discussion') return session;
  return beginRound(session, random);
}

export function evaluateWinner(players: readonly Player[]): Result | null {
  const alive = players.filter((player) => !player.eliminated);
  const civilians = alive.filter((player) => player.role === 'civilian').length;
  const undercover = alive.filter((player) => player.role === 'undercover').length;
  const white = alive.filter((player) => player.role === 'white').length;
  if (undercover + white === 0) return { side: 'civilians', reason: 'eliminations' };
  if (undercover + white >= civilians) {
    const side = undercover && white ? 'opposition' : undercover ? 'undercover' : 'white';
    return { side, reason: 'parity' };
  }
  return null;
}

function finishOrDiscuss(session: GameSession): GameSession {
  const result = evaluateWinner(session.players);
  return { ...session, guesserId: null, result, phase: result ? 'finished' : 'discussion' };
}

export function eliminate(session: GameSession, id: string): GameSession {
  if (session.phase !== 'discussion') return session;
  const player = session.players.find((candidate) => candidate.id === id && !candidate.eliminated);
  if (!player) return session;
  const next = { ...session, players: session.players.map((candidate) => candidate.id === id ? { ...candidate, eliminated: true } : candidate) };
  // A removed Mr. White may guess before evaluating any end condition.
  if (player.role === 'white') return { ...next, phase: 'guess', guesserId: id };
  return finishOrDiscuss(next);
}

export function judgeGuess(session: GameSession, correct: boolean): GameSession {
  if (session.phase !== 'guess' || !session.guesserId) return session;
  if (correct) return {
    ...session,
    phase: 'finished',
    result: { side: 'white', reason: 'correct-guess', guesserId: session.guesserId },
    guesserId: null,
  };
  return finishOrDiscuss(session);
}

/** Explicit early termination is never a win for any faction. */
export function endGame(session: GameSession): GameSession {
  if (session.phase === 'finished') return session;
  return { ...session, phase: 'finished', guesserId: null, result: { side: 'none', reason: 'abandoned' } };
}
