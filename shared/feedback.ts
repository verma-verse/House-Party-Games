export const FEEDBACK_CATEGORIES = ['Bug report', 'New game suggestion', 'Feature request', 'General feedback'] as const;
export const FEEDBACK_GAMES = ['Mr. White', 'Mafia', 'Fishbowl', 'Who Am I?'] as const;
export const FEEDBACK_MESSAGE_LIMIT = 2000;
export const FEEDBACK_EMAIL_LIMIT = 254;

export type FeedbackCategory = typeof FEEDBACK_CATEGORIES[number];
export type FeedbackGame = typeof FEEDBACK_GAMES[number];

export interface Feedback {
  category: FeedbackCategory;
  game: FeedbackGame | '';
  message: string;
  email: string;
}
