import type { Command, Snapshot } from '../../../shared/fishbowl';
import { createMultiplayerClient } from '../../lib/multiplayer';
export const { savedName, savedToken, forgetRoom, enterRoom, useRoom } = createMultiplayerClient<Snapshot, Command>('fishbowl');
