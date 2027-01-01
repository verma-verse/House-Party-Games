import test from 'node:test';
import assert from 'node:assert/strict';
import { choosePair, createGame, endGame, hideAndPass, revealWord } from '../src/games/mr-white/engine.ts';
import type { GameSetup } from '../src/games/mr-white/types.ts';
import { GAME_KEY, PROFILE_KEY, loadGame, loadProfile, rememberSetup, saveGame, saveProfile, loadWordHistory, saveWordHistory, uniqueNames } from '../src/lib/storage.ts';

function mockStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  };
}

const setup: GameSetup = { names: ['Asha', 'Ravi', 'Maya', 'Dev', 'Isha'], undercoverCount: 1, whiteCount: 1, difficulty: 'easy', category: 'all' };

test('profile remembers every unique name even when subsequent group is smaller', () => {
  const storage = mockStorage();
  const first = rememberSetup(loadProfile(storage), setup);
  assert.equal(saveProfile(storage, first), true);
  const next = rememberSetup(loadProfile(storage), { ...setup, names: ['Asha', 'Maya', 'Ravi'], undercoverCount: 0 });
  assert.equal(saveProfile(storage, next), true);
  const loaded = loadProfile(storage);
  assert.deepEqual(loaded.knownNames, setup.names);
  assert.deepEqual(loaded.lastSetup?.names, ['Asha', 'Maya', 'Ravi']);
  assert.deepEqual(uniqueNames([' A ', 'a', 1, 'B', '']), ['a', 'B']);
});

test('migration preserves the old lobby player names', () => {
  const store = mockStorage();
  store.setItem('house-party-games:v1', JSON.stringify({ players: ['A', 'B', 'C'], rules: {} }));
  assert.deepEqual(loadProfile(store).knownNames, ['A', 'B', 'C']);
});

test('game round-trips and a previously consumed private reveal stays consumed', () => {
  const store = mockStorage();
  let game = createGame(setup, choosePair(setup, []).pair);
  game = revealWord(game);
  assert.equal(saveGame(store, game), true);
  const restored = loadGame(store)!;
  assert.deepEqual(restored, game);
  assert.equal(revealWord(restored), restored);
  assert.equal(hideAndPass(restored).revealIndex, 1);
});

test('invalid or absent storage is safely ignored', () => {
  const store = mockStorage();
  store.setItem(GAME_KEY, '{broken}');
  store.setItem(PROFILE_KEY, '[]');
  assert.equal(loadGame(store), null);
  assert.deepEqual(loadProfile(store), { knownNames: [], lastSetup: null });
  const game = createGame(setup, choosePair(setup, []).pair);
  store.setItem(GAME_KEY, JSON.stringify({ ...game, revealIndex: 9999 }));
  assert.equal(loadGame(store), null);
  assert.equal(saveGame(null, game), false);
});

test('word history persists in the current browser session', () => {
  const store = mockStorage();
  assert.deepEqual(loadWordHistory(store), []);
  assert.equal(saveWordHistory(store, ['pair-a', 'pair-b', 'pair-a']), true);
  assert.deepEqual(loadWordHistory(store), ['pair-a', 'pair-b']);
});

test('an ended-early game restores as finished with no winner', () => {
  const storage = mockStorage();
  const game = endGame(createGame(setup, choosePair(setup, []).pair));
  assert.equal(saveGame(storage, game), true);
  assert.deepEqual(loadGame(storage), game);
});
