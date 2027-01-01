import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_GUIDES } from '../src/data/gameGuides.ts';

test('every game card has a complete How to Play guide and a working game destination', () => {
  const expected = ['mr-white', 'mafia', 'fishbowl', 'who-am-i'];
  assert.deepEqual(Object.keys(GAME_GUIDES).sort(), expected.sort());

  for (const [id, guide] of Object.entries(GAME_GUIDES)) {
    assert.ok(guide.title.length > 0, id + ' has a title');
    assert.ok(guide.summary.length > 0, id + ' has a summary');
    assert.ok(guide.objective.length > 0, id + ' has a goal');
    assert.ok(guide.players.length > 0, id + ' has a player range');
    assert.ok(guide.devices.length > 0, id + ' explains device setup');
    assert.ok(guide.playPath.startsWith('/'), id + ' has an internal play route');
    assert.ok(guide.sections.length >= 4, id + ' has multiple guide sections');

    for (const section of guide.sections) {
      assert.ok(section.title.trim().length > 0, id + ' has a titled section');
      assert.ok(
        Boolean(section.intro || section.paragraphs?.length || section.bullets?.length || section.steps?.length || section.table),
        id + '/' + section.title + ' contains guidance',
      );
      if (section.table) {
        assert.ok(section.table.headers.length >= 2, id + '/' + section.title + ' table has headers');
        assert.ok(section.table.rows.length > 0, id + '/' + section.title + ' table has rows');
        for (const row of section.table.rows) {
          assert.equal(row.length, section.table.headers.length, id + '/' + section.title + ' table rows align');
        }
      }
    }
  }
});

test('each guide includes game-specific rules, characters or modes', () => {
  const mrWhite = GAME_GUIDES['mr-white'];
  assert.ok(mrWhite.sections.some(section => section.table?.rows.some(row => row[0] === 'Mr. White')));

  const mafia = GAME_GUIDES.mafia;
  for (const character of ['Mafia', 'Villager', 'Detective', 'Doctor', 'Witch', 'Suicide Bomber']) {
    assert.ok(mafia.sections.some(section => section.table?.rows.some(row => row[0] === character)));
  }

  const fishbowl = GAME_GUIDES.fishbowl;
  for (const mode of ['Description', 'Password', 'Charades']) {
    assert.ok(fishbowl.sections.some(section => section.table?.rows.some(row => row[0] === mode)));
  }

  const whoAmI = GAME_GUIDES['who-am-i'];
  assert.ok(whoAmI.sections.some(section => section.table?.rows.some(row => row[0] === 'Yes')));
});
