import type { PublicEvent, Snapshot } from '../../../../shared/mafia.ts';
import type { NarrationContext } from './types.ts';

function eventBucketKey(event: PublicEvent): string {
  switch (event.type) {
    case 'ROLE_WAKE':
      return `ROLE_WAKE:${event.role}`;
    case 'ROLE_SLEEP':
      return `ROLE_SLEEP:${event.role}`;
    case 'MORNING':
      return event.eliminatedPlayerName ? 'MORNING:ELIMINATED' : 'MORNING:PEACEFUL';
    case 'PLAYER_ELIMINATED':
      return `PLAYER_ELIMINATED:${event.cause}`;
    case 'GAME_OVER':
      return `GAME_OVER:${event.winner}`;
    default:
      return event.type;
  }
}

export function buildNarrationContext(state: Snapshot, current: PublicEvent): NarrationContext {
  const prior = state.publicEvents
    .filter(event => event.id <= current.id)
    .sort((a, b) => a.id - b.id);

  let peacefulNightStreak = 0;
  for (let i = prior.length - 1; i >= 0; i--) {
    const event = prior[i];
    if (event.type !== 'MORNING') continue;
    if (!event.eliminatedPlayerName) peacefulNightStreak += 1;
    else break;
  }

  let noEliminationStreak = 0;
  for (let i = prior.length - 1; i >= 0; i--) {
    const event = prior[i];
    if (event.type === 'NO_ELIMINATION') noEliminationStreak += 1;
    else if (event.type === 'PLAYER_ELIMINATED' && event.cause === 'VOTE') break;
  }

  let eliminationsSoFar = 0;
  const bucketCounts: Record<string, number> = {};
  for (const event of prior) {
    if (
      (event.type === 'MORNING' && Boolean(event.eliminatedPlayerName)) ||
      (event.type === 'PLAYER_ELIMINATED' && event.cause === 'VOTE')
    ) {
      eliminationsSoFar += 1;
    }
    if (event.id < current.id) {
      const key = eventBucketKey(event);
      bucketCounts[key] = (bucketCounts[key] ?? 0) + 1;
    }
  }

  const aliveCount = state.players.filter(player => player.alive).length;

  return {
    gameId: state.gameId,
    phase: state.phase,
    aliveCount,
    isEndgame: aliveCount <= 4,
    peacefulNightStreak,
    noEliminationStreak,
    isFirstBlood: eliminationsSoFar === 1,
    bucketCounts,
  };
}
