import type { PublicEvent } from '../../../../shared/mafia.ts';

/** Public narration only. Never add roles, night choices or Detective results here. */
export function narrationText(event: PublicEvent): string | null {
  switch (event.type) {
    case 'GAME_STARTED':
      return 'The game is beginning. Everyone, close your eyes.';
    case 'NIGHT_STARTED':
      return event.night === 1 ? 'Night has fallen. Everyone, close your eyes.' : 'Night has fallen. Everyone, go to sleep.';
    case 'ROLE_WAKE':
      if (event.role === 'WITCH') return 'Witch, wake up. Choose one player to spell.';
      if (event.role === 'MAFIA') return 'Mafia, wake up. Discuss your target and finalize the kill before time runs out.';
      if (event.role === 'DETECTIVE') return 'Detective, wake up. Choose one player to investigate.';
      return 'Doctor, wake up. Choose one player to protect.';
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
      return event.cause === 'VOTE'
        ? event.playerName + ' has been eliminated by the group.'
        : null;
    case 'BOMBER_DETONATED':
      // The Bomber reveals themselves verbally; the app must not speak this event.
      return null;
    case 'GAME_OVER':
      return event.winner === 'TOWN' ? 'Town has won the game.' : 'Mafia has won the game.';
    case 'HOST_CHANGED':
      return null;
  }
}
