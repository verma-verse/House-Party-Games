import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';
import { blockedNavigationAction, shouldBlockGameNavigation } from './navigationPolicy';

interface Options {
  isGameActive: () => boolean;
  isPlayRoute: (pathname: string) => boolean;
  isDialogOpen: () => boolean;
  onConfirmExit: (destination: string) => void;
  onDismissDialog: () => void;
}

/**
 * Block in-app navigation without pushing history entries for dialogs or game
 * phases. React Router restores the current history entry after a blocked POP.
 * Resetting the blocker allows a subsequent Back to cancel the open dialog.
 */
export function useGameNavigationGuard(options: Options) {
  const { isGameActive, isPlayRoute, isDialogOpen, onConfirmExit, onDismissDialog } = options;
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) =>
    shouldBlockGameNavigation({
      gameActive: isGameActive(),
      onPlayRoute: isPlayRoute(currentLocation.pathname),
      dialogOpen: isDialogOpen(),
      historyAction,
      currentPath: currentLocation.pathname,
      nextPath: nextLocation.pathname,
    }),
  );
  const handled = useRef<unknown>(null);

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      handled.current = null;
      return;
    }
    // React may re-render before a reset is reflected by the RouterProvider.
    // A blocked attempt must produce exactly one dialog action.
    if (handled.current === blocker) return;
    handled.current = blocker;
    const action = blockedNavigationAction(isDialogOpen());
    const destination = blocker.location.pathname;
    blocker.reset();

    if (action === 'dismiss-dialog') onDismissDialog();
    else onConfirmExit(destination);
  }, [blocker, isDialogOpen, onConfirmExit, onDismissDialog]);
}
