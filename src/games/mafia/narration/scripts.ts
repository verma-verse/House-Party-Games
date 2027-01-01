import type { PublicEvent } from '../../../../shared/mafia.ts';

/** Public narration only. Never add roles, night choices or Detective results here. */
export function narrationText(event: PublicEvent): string | null {
  switch (event.type) {
    case 'GAME_STARTED':
      return null;
    case 'NIGHT_STARTED':
      return event.night === 1
        ? 'The game is beginning. Everyone, close your eyes.'
        : 'Night has fallen. Everyone, close your eyes.';
    case 'ROLE_WAKE':
      if (event.role === 'WITCH') return 'Witch, wake up. Spell one player.';
      if (event.role === 'MAFIA') return 'Mafia, wake up. Choose and finalize your target.';
      if (event.role === 'DETECTIVE') return 'Detective, wake up. Investigate one player.';
      return 'Doctor, wake up. Protect one player.';
    case 'ROLE_SLEEP':
      return event.role === 'MAFIA' ? 'Mafia, go to sleep.' : event.role[0] + event.role.slice(1).toLowerCase() + ', go to sleep.';
    case 'MORNING':
      return event.eliminatedPlayerName
        ? 'Everyone, wake up. ' + event.eliminatedPlayerName + ' has been eliminated.'
        : 'Everyone, wake up. Nobody was eliminated during the night.';
    case 'DISCUSSION_STARTED':
      return 'Discussion is open. You may discuss and vote now. The host will close the round.';
    case 'DISCUSSION_WARNING':
      return 'Discussion time is over. Please move towards a vote.';
    case 'NO_ELIMINATION':
      return 'The group did not reach the required majority. Nobody was eliminated.';
    case 'PLAYER_ELIMINATED':
      return event.cause === 'VOTE' ? event.playerName + ' has been eliminated by the group.' : null;
    case 'BOMBER_DETONATED':
      return null;
    case 'GAME_OVER':
      return event.winner === 'TOWN' ? 'Town has won the game.' : 'Mafia has won the game.';
    case 'HOST_CHANGED':
      return null;
  }
}
