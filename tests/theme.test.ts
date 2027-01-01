import test from 'node:test';
import assert from 'node:assert/strict';
import { gameForPath, nextTheme, normalizeTheme, THEME_STORAGE_KEY } from '../src/lib/theme.ts';

test('Retro Pop is the default and only the supported dark preference is restored', () => {
  assert.equal(THEME_STORAGE_KEY, 'houseparty.theme');
  for (const value of [undefined, null, '', 'light', 'invalid', 'DARK']) assert.equal(normalizeTheme(value), 'light');
  assert.equal(normalizeTheme('dark'), 'dark');
});
test('theme toggles both ways', () => {
  assert.equal(nextTheme('light'), 'dark');
  assert.equal(nextTheme('dark'), 'light');
});
test('game color scope applies to setup, playing, results, online room and instructions', () => {
  for (const game of ['mr-white', 'mafia', 'fishbowl', 'who-am-i']) {
    assert.equal(gameForPath('/' + game), game);
    assert.equal(gameForPath('/' + game + '/room/ABC234'), game);
    assert.equal(gameForPath('/how-to-play/' + game), game);
  }
  assert.equal(gameForPath('/mr-white/play'), 'mr-white');
  assert.equal(gameForPath('/mr-white/results'), 'mr-white');
  assert.equal(gameForPath('/'), undefined);
  assert.equal(gameForPath('/how-to-play/unknown'), undefined);
});
