import type { NarrationPackId, PublicEvent } from '../../../../shared/mafia.ts';
import { NARRATION_PACKS } from './packs/index.ts';
import type { NarrationContext } from './types.ts';

export const DEFAULT_NARRATION_CONTEXT: NarrationContext = {
  gameId: 'default',
  phase: 'night',
  aliveCount: 5,
  isEndgame: false,
  peacefulNightStreak: 0,
  noEliminationStreak: 0,
  isFirstBlood: false,
  bucketCounts: {},
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically shuffles a phrase pool per gameId + bucket so:
 * - Every new game gets a fresh random order
 * - No phrase repeats until the entire pool has been used
 * - Multiple unmuted devices in the same room always speak the exact same line
 */
function pickFromDeck<T>(items: T[], gameId: string | number, bucketKey: string, occurrenceIndex: number): T {
  if (items.length <= 1) return items[0];
  const cycle = Math.floor(occurrenceIndex / items.length);
  const offset = occurrenceIndex % items.length;
  const rng = mulberry32(hashString(`${gameId}:${bucketKey}:cycle:${cycle}`));
  const deck = items.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck[offset];
}

/** Public narration only. Never add roles, night choices or Detective results here. */
export function narrationText(
  event: PublicEvent,
  ctx: NarrationContext = DEFAULT_NARRATION_CONTEXT,
  packId: NarrationPackId = 'classic'
): string | null {
  const pack = NARRATION_PACKS[packId] ?? NARRATION_PACKS.classic;

  switch (event.type) {
    case 'GAME_STARTED':
      return pickFromDeck(pack.gameStarted, ctx.gameId, 'GAME_STARTED', ctx.bucketCounts['GAME_STARTED'] ?? 0);

    case 'NIGHT_STARTED': {
      const occurrence = ctx.bucketCounts['NIGHT_STARTED'] ?? 0;
      if (event.night === 1) {
        return pickFromDeck(pack.nightStarted.first, ctx.gameId, 'NIGHT_STARTED:first', occurrence);
      }
      if (ctx.isEndgame) {
        return pickFromDeck(pack.nightStarted.endgame, ctx.gameId, 'NIGHT_STARTED:endgame', occurrence);
      }
      if (event.night >= 4) {
        return pickFromDeck(pack.nightStarted.late, ctx.gameId, 'NIGHT_STARTED:late', occurrence);
      }
      return pickFromDeck(pack.nightStarted.default, ctx.gameId, 'NIGHT_STARTED:default', occurrence);
    }

    case 'ROLE_WAKE': {
      const key = `ROLE_WAKE:${event.role}`;
      return pickFromDeck(pack.roleWake[event.role], ctx.gameId, key, ctx.bucketCounts[key] ?? 0);
    }

    case 'ROLE_SLEEP': {
      const key = `ROLE_SLEEP:${event.role}`;
      return pickFromDeck(pack.roleSleep[event.role], ctx.gameId, key, ctx.bucketCounts[key] ?? 0);
    }

    case 'MORNING': {
      if (event.eliminatedPlayerName) {
        const occurrence = ctx.bucketCounts['MORNING:ELIMINATED'] ?? 0;
        const pool = ctx.isFirstBlood
          ? pack.morningEliminated.firstBlood
          : ctx.isEndgame
            ? pack.morningEliminated.endgame
            : pack.morningEliminated.default;
        const subKey = ctx.isFirstBlood ? 'firstBlood' : ctx.isEndgame ? 'endgame' : 'default';
        return pickFromDeck(pool, ctx.gameId, `MORNING:ELIMINATED:${subKey}`, occurrence)(
          event.eliminatedPlayerName
        );
      }
      const occurrence = ctx.bucketCounts['MORNING:PEACEFUL'] ?? 0;
      const isStreak = ctx.peacefulNightStreak >= 2;
      const pool = isStreak ? pack.morningPeaceful.streak : pack.morningPeaceful.default;
      return pickFromDeck(pool, ctx.gameId, `MORNING:PEACEFUL:${isStreak ? 'streak' : 'default'}`, occurrence);
    }

    case 'DISCUSSION_STARTED': {
      const occurrence = ctx.bucketCounts['DISCUSSION_STARTED'] ?? 0;
      const pool = ctx.isEndgame ? pack.discussionStarted.endgame : pack.discussionStarted.default;
      return pickFromDeck(
        pool,
        ctx.gameId,
        `DISCUSSION_STARTED:${ctx.isEndgame ? 'endgame' : 'default'}`,
        occurrence
      );
    }

    case 'DISCUSSION_WARNING':
      return pickFromDeck(
        pack.discussionWarning,
        ctx.gameId,
        'DISCUSSION_WARNING',
        ctx.bucketCounts['DISCUSSION_WARNING'] ?? 0
      );

    case 'NO_ELIMINATION': {
      const occurrence = ctx.bucketCounts['NO_ELIMINATION'] ?? 0;
      const isStreak = ctx.noEliminationStreak >= 2;
      const pool = isStreak ? pack.noElimination.streak : pack.noElimination.default;
      return pickFromDeck(pool, ctx.gameId, `NO_ELIMINATION:${isStreak ? 'streak' : 'default'}`, occurrence);
    }

    case 'PLAYER_ELIMINATED': {
      if (event.cause !== 'VOTE') return null;
      const occurrence = ctx.bucketCounts['PLAYER_ELIMINATED:VOTE'] ?? 0;
      const pool = ctx.isFirstBlood ? pack.voteEliminated.firstBlood : pack.voteEliminated.default;
      return pickFromDeck(
        pool,
        ctx.gameId,
        `PLAYER_ELIMINATED:VOTE:${ctx.isFirstBlood ? 'firstBlood' : 'default'}`,
        occurrence
      )(event.playerName);
    }

    case 'HOST_CHANGED': {
      if (ctx.phase === 'night') return null;
      return pickFromDeck(
        pack.hostChangedDay,
        ctx.gameId,
        'HOST_CHANGED',
        ctx.bucketCounts['HOST_CHANGED'] ?? 0
      )(event.hostName);
    }

    case 'GAME_OVER': {
      const key = `GAME_OVER:${event.winner}`;
      return pickFromDeck(pack.gameOver[event.winner], ctx.gameId, key, ctx.bucketCounts[key] ?? 0);
    }

    case 'BOMBER_DETONATED':
      return null;
  }
}
