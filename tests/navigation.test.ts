import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldBlockGameNavigation, blockedNavigationAction } from '../src/hooks/navigationPolicy.ts';
import { isMrWhitePlay, MR_WHITE } from '../src/games/mr-white/paths.ts';
import type { NavigationAttempt } from '../src/hooks/navigationPolicy.ts';

const active: NavigationAttempt = {
  gameActive: true,
  onPlayRoute: true,
  dialogOpen: false,
  historyAction: 'POP',
  currentPath: MR_WHITE.play,
  nextPath: MR_WHITE.setup,
};

test('back or another in-app exit during play is blocked', () => {
  assert.equal(shouldBlockGameNavigation(active), true);
  assert.equal(shouldBlockGameNavigation({ ...active, historyAction: 'PUSH', nextPath: '/' }), true);
  assert.equal(shouldBlockGameNavigation({ ...active, historyAction: 'PUSH', nextPath: MR_WHITE.play }), false);
  assert.equal(blockedNavigationAction(false), 'confirm-exit');
});

test('Back always dismisses an open dialog first, including setup confirmations', () => {
  assert.equal(shouldBlockGameNavigation({ ...active, dialogOpen: true }), true);
  assert.equal(shouldBlockGameNavigation({ ...active, onPlayRoute: false, gameActive: false, dialogOpen: true }), true);
  assert.equal(blockedNavigationAction(true), 'dismiss-dialog');
});

test('setup, finished games and intentional post-confirmation navigation are not blocked', () => {
  assert.equal(shouldBlockGameNavigation({ ...active, onPlayRoute: false }), false);
  assert.equal(shouldBlockGameNavigation({ ...active, gameActive: false }), false);
  assert.equal(shouldBlockGameNavigation({ ...active, gameActive: false, historyAction: 'REPLACE', nextPath: MR_WHITE.results }), false);
});

test('game route matching supports trailing slash without mistaking setup or results for play', () => {
  assert.equal(isMrWhitePlay(MR_WHITE.play), true);
  assert.equal(isMrWhitePlay(MR_WHITE.play + '/'), true);
  assert.equal(isMrWhitePlay(MR_WHITE.setup), false);
  assert.equal(isMrWhitePlay(MR_WHITE.results), false);
  assert.equal(isMrWhitePlay('/fishbowl/room/ABCD'), false);
});
