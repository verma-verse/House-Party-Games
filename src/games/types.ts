export interface GameDefinition {
  id: string;
  title: string;
  category: string;
  players: string;
  description: string;
  defaultRules: string;
  theme: 'sage' | 'peach';
}
