import { secretClues } from './secret-clues';
import { fishbowlCircle } from './fishbowl-circle';
import type { GameDefinition } from './types';

export const games: readonly GameDefinition[] = [secretClues, fishbowlCircle];
