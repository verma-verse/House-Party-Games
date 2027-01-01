import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, loadState, saveState, STORAGE_KEY } from '../src/lib/storage.ts';

function mockStorage(initial: string | null = null) {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (key: string, content: string) => {
      assert.equal(key, STORAGE_KEY);
      value = content;
    },
  };
}

test('fresh, missing, or unreadable storage starts with empty state', () => {
  assert.deepEqual(loadState(mockStorage()), defaultState());
  assert.deepEqual(loadState(mockStorage('bad JSON')), defaultState());
  assert.deepEqual(loadState(null), defaultState());
});

test('rules and player names round-trip', () => {
  const storage = mockStorage();
  const state = { players: ['Asha', 'Ravi'], rules: { 'secret-clues': 'One clue per turn' } };
  assert.equal(saveState(storage, state), true);
  assert.deepEqual(loadState(storage), state);
});

test('invalid stored values and duplicate names are removed', () => {
  const storage = mockStorage(JSON.stringify({ players: [' A ', 'a', 'B', 7, ' '], rules: { valid: 'yes', bad: false } }));
  assert.deepEqual(loadState(storage), { players: ['A', 'B'], rules: { valid: 'yes' } });
});

test('unavailable or quota-exceeded storage does not crash', () => {
  assert.equal(saveState(null, defaultState()), false);
  assert.equal(saveState({ getItem: () => null, setItem: () => { throw Error('quota'); } }, defaultState()), false);
});
