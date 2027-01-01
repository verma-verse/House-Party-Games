import type { GameDefinition } from './types';

export const secretClues = {
  id: 'secret-clues',
  title: 'Secret Clues',
  category: 'Social deduction',
  players: '5+ players',
  description: 'Give careful hints, spot unusual clues and work out who is bluffing.',
  defaultRules: 'Draft rules: Give each player a hidden concept; a minority has a different concept or no concept. Each person offers a clue in turn, then the group discusses and votes. Agree beforehand on role reveals, voting ties and when the round ends.',
  theme: 'sage',
} satisfies GameDefinition;
