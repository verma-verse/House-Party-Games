export interface NavigationAttempt {
  gameActive: boolean;
  onPlayRoute: boolean;
  dialogOpen: boolean;
  historyAction: 'POP' | 'PUSH' | 'REPLACE';
  currentPath: string;
  nextPath: string;
}

/** Dialog back presses get priority over game-exit prompts. */
export function shouldBlockGameNavigation(attempt: NavigationAttempt): boolean {
  if (attempt.dialogOpen && attempt.historyAction === 'POP') return true;
  return attempt.gameActive && attempt.onPlayRoute &&
    (attempt.historyAction === 'POP' || attempt.currentPath !== attempt.nextPath);
}

export function blockedNavigationAction(dialogOpen: boolean): 'dismiss-dialog' | 'confirm-exit' {
  return dialogOpen ? 'dismiss-dialog' : 'confirm-exit';
}
