import type { Command, Snapshot } from '../../../shared/mafia.ts';
import { createMultiplayerClient } from '../../lib/multiplayer';

export const { savedName, savedToken, forgetRoom, enterRoom, useRoom } =
  createMultiplayerClient<Snapshot, Command>('mafia');
