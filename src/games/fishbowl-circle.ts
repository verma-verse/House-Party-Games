import type { GameDefinition } from './types';

export const fishbowlCircle = {
  id: 'fishbowl-circle',
  title: 'Fishbowl Circle',
  category: 'Team guessing',
  players: '6+ players',
  description: 'Write original prompts, split into teams and guess as many as you can before time runs out.',
  defaultRules: 'Draft rules: Each player contributes prompts to a shared bowl. Teams alternate timed turns. Before playing, agree on permitted clues, turn duration, points and whether to reuse prompts in later rounds.',
  theme: 'peach',
} satisfies GameDefinition;
