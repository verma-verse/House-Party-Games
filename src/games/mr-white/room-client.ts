import type { MrWhiteSnapshot, MrWhiteCommand } from '../../../shared/mr-white';
import { createMultiplayerClient } from '../../lib/multiplayer';
export const { savedName, savedToken, enterRoom, useRoom } = createMultiplayerClient<MrWhiteSnapshot, MrWhiteCommand>('mr-white');
