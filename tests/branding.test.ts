import assert from 'node:assert/strict';
import test from 'node:test';
import { pageTitleForPath, SITE_TITLE } from '../src/lib/branding.ts';

test('the homepage and unrecognized pages use the branded site title', () => {
  assert.equal(pageTitleForPath('/'), SITE_TITLE);
  assert.equal(pageTitleForPath('/unknown'), SITE_TITLE);
});
test('game and rules titles identify the current game', () => {
  for (const [id, name] of [['mr-white', 'Mr. White'], ['mafia', 'Mafia'], ['fishbowl', 'Fishbowl'], ['who-am-i', 'Who Am I?']]) {
    assert.equal(pageTitleForPath('/' + id), name + ' | houseparty.');
    assert.equal(pageTitleForPath('/how-to-play/' + id), 'How to play ' + name + ' | houseparty.');
    assert.equal(pageTitleForPath('/' + id + '/room/ABC234'), name + ' · Online room | houseparty.');
  }
});
test('local play and results have descriptive titles without private game data', () => {
  assert.equal(pageTitleForPath('/mr-white/play'), 'Mr. White · Playing | houseparty.');
  assert.equal(pageTitleForPath('/mr-white/results'), 'Mr. White · Results | houseparty.');
  assert.equal(pageTitleForPath('/MAFIA/ROOM/SECRET'), 'Mafia · Online room | houseparty.');
});
