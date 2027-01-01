import type { WhoCommand, WhoSnapshot } from '../../../shared/who-am-i';
import { createMultiplayerClient } from '../../lib/multiplayer';
export const { savedName, savedToken, forgetRoom, enterRoom, useRoom } = createMultiplayerClient<WhoSnapshot, WhoCommand>('who-am-i');
