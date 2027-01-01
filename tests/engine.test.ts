import test from 'node:test';
import assert from 'node:assert/strict';
import { choosePair, createGame, eliminate, endGame, evaluateWinner, hideAndPass, judgeGuess, nextRound, nextSpeaker, revealWord, speakingOrder, validateSetup, wordFor } from '../src/games/mr-white/engine.ts';
import { WORD_PAIRS, availablePairs, categoriesFor } from '../src/games/mr-white/words.ts';
import type { Difficulty, GameSession, GameSetup, Player } from '../src/games/mr-white/types.ts';

const setup: GameSetup = {
  names: ['Asha', 'Ravi', 'Maya', 'Dev', 'Ari', 'Isha', 'Nia'],
  undercoverCount: 1, whiteCount: 1, difficulty: 'easy', category: 'all',
};
const random = () => 0.51;
const pair = WORD_PAIRS[0];
const create = () => createGame(setup, pair, random);
function toDiscussion(game = create()) {
  for (let i = 0; i < game.players.length; i++) game = hideAndPass(revealWord(game), random);
  assert.equal(game.phase, 'speaking');
  for (let i = 0; i < game.speakingOrder.length; i++) game = nextSpeaker(game);
  assert.equal(game.phase, 'discussion');
  return game;
}
function role(game: GameSession, role: Player['role']) {
  return game.players.find(player => player.role === role && !player.eliminated)!;
}

test('setup validation enforces unique names, valid counts, opposing minority and eligible words', () => {
  assert.equal(validateSetup(setup), null);
  assert.match(validateSetup({ ...setup, names: ['A', 'a', 'B'] })!, /unique/);
  assert.match(validateSetup({ ...setup, names: ['A', ' ', 'B'] })!, /name/);
  assert.match(validateSetup({ ...setup, undercoverCount: 3, whiteCount: 1 })!, /fewer/);
  assert.match(validateSetup({ ...setup, undercoverCount: -1 })!, /non-negative/);
  assert.match(validateSetup({ ...setup, undercoverCount: 0, whiteCount: 0 })!, /at least one/);
  assert.match(validateSetup({ ...setup, category: 'invalid' })!, /valid difficulty/);
  assert.equal(validateSetup({ ...setup, names: ['A', 'B', 'C'], whiteCount: 0 }), null);
});

test('word bank is unique, varied and English text only', () => {
  assert.equal(new Set(WORD_PAIRS.map(pair => pair.id)).size, WORD_PAIRS.length);
  for (const difficulty of ['easy', 'medium', 'hard'] as Difficulty[]) {
    const pool = availablePairs(difficulty, 'all');
    assert.ok(pool.length >= 30);
    assert.ok(categoriesFor(difficulty).length >= 5);
    assert.ok(pool.every(pair => pair.words[0] !== pair.words[1] && pair.words.every(word => /^[A-Za-z -]+$/.test(word))));
  }
});

test('pair selection starts randomly, avoids used pairs, and only recycles exhausted pool', () => {
  const pool = availablePairs('easy', 'Food & drink');
  const food = { ...setup, category: 'Food & drink' };
  let seen: string[] = [availablePairs('hard', 'all')[0].id];
  const initial = choosePair(food, seen, () => 0.99);
  assert.equal(initial.pair.id, pool[pool.length - 1].id);
  seen = initial.seenPairIds;
  const selected = new Set([initial.pair.id]);
  for (let i = 1; i < pool.length; i++) {
    const next = choosePair(food, seen, random);
    assert.equal(selected.has(next.pair.id), false);
    selected.add(next.pair.id);
    seen = next.seenPairIds;
  }
  const lastChosen = seen[seen.length - 1];
  const recycled = choosePair(food, seen, random);
  assert.equal(selected.has(recycled.pair.id), true);
  assert.notEqual(recycled.pair.id, lastChosen);
  assert.ok(recycled.seenPairIds.includes(availablePairs('hard', 'all')[0].id));
});

test('role assignment respects all counts and word access', () => {
  const game = create();
  assert.equal(game.players.filter(player => player.role === 'civilian').length, 5);
  assert.equal(game.players.filter(player => player.role === 'undercover').length, 1);
  assert.equal(game.players.filter(player => player.role === 'white').length, 1);
  assert.equal(wordFor(game, role(game, 'civilian')), game.civilianWord);
  assert.equal(wordFor(game, role(game, 'undercover')), game.undercoverWord);
  assert.equal(wordFor(game, role(game, 'white')), null);
  assert.notEqual(game.civilianWord, game.undercoverWord);
});

test('one-time reveal must be consumed before passing and no earlier player can be revisited', () => {
  const game = create();
  assert.equal(hideAndPass(game), game);
  const revealed = revealWord(game);
  assert.equal(revealed.phase, 'revealed');
  assert.equal(revealWord(revealed), revealed);
  const next = hideAndPass(revealed);
  assert.equal(next.revealIndex, 1);
  assert.equal(next.phase, 'handoff');
  assert.equal(hideAndPass(next), next);
});

test('speaking order is random, active only, and never starts with Mr. White', () => {
  const game = create();
  game.players[0].eliminated = true;
  for (let i = 0; i < 100; i++) {
    const order = speakingOrder(game.players);
    assert.equal(order.includes(game.players[0].id), false);
    assert.equal(order.length, game.players.length - 1);
    assert.equal(new Set(order).size, order.length);
    assert.notEqual(game.players.find(player => player.id === order[0])?.role, 'white');
  }
});

test('group can eliminate repeatedly or begin another round without an elimination', () => {
  let game = toDiscussion();
  const second = nextRound(game, random);
  assert.equal(second.round, 2);
  assert.equal(second.phase, 'speaking');
  const civilian = role(game, 'civilian');
  game = eliminate(game, civilian.id);
  assert.equal(game.phase, 'discussion');
  assert.equal(game.players.find(player => player.id === civilian.id)?.eliminated, true);
  assert.equal(eliminate(game, civilian.id), game);
  const another = role(game, 'civilian');
  game = eliminate(game, another.id);
  assert.equal(game.phase, 'discussion');
  assert.equal(game.round, 1);
  const next = nextRound(game, random);
  assert.equal(next.round, 2);
  assert.ok(!next.speakingOrder.includes(civilian.id));
});

test('eliminated Mr. White can guess before checking victory, correct guess wins', () => {
  const game = toDiscussion();
  const white = role(game, 'white');
  const guessing = eliminate(game, white.id);
  assert.equal(guessing.phase, 'guess');
  assert.equal(guessing.guesserId, white.id);
  assert.equal(nextRound(guessing), guessing);
  assert.equal(eliminate(guessing, role(game, 'civilian').id), guessing);
  const result = judgeGuess(guessing, true);
  assert.equal(result.phase, 'finished');
  assert.deepEqual(result.result, { side: 'white', reason: 'correct-guess', guesserId: white.id });
  assert.equal(judgeGuess(result, false), result);
});

test('invalid White guess returns to discussion or civilian victory if last opponent', () => {
  const game = toDiscussion();
  const guessing = eliminate(game, role(game, 'white').id);
  assert.equal(judgeGuess(guessing, false).phase, 'discussion');
  const lastWhite = eliminate(eliminate(game, role(game, 'undercover').id), role(game, 'white').id);
  assert.equal(lastWhite.phase, 'guess');
  const finished = judgeGuess(lastWhite, false);
  assert.equal(finished.phase, 'finished');
  assert.equal(finished.result?.side, 'civilians');
});

test('any of multiple Mr. Whites can win with a correct guess', () => {
  const multiple = toDiscussion(createGame({ ...setup, whiteCount: 2 }, pair, random));
  const first = role(multiple, 'white');
  const continued = judgeGuess(eliminate(multiple, first.id), false);
  assert.equal(continued.phase, 'discussion');
  const second = role(continued, 'white');
  assert.notEqual(second.id, first.id);
  assert.equal(judgeGuess(eliminate(continued, second.id), true).result?.guesserId, second.id);
});

test('parity ends the game, surviving opposing factions win together or separately', () => {
  let game = toDiscussion();
  for (let i = 0; i < 3; i++) game = eliminate(game, role(game, 'civilian').id);
  assert.equal(game.phase, 'finished');
  assert.deepEqual(game.result, { side: 'opposition', reason: 'parity' });
  const players: Player[] = [
    { id: '1', name: 'A', role: 'civilian', eliminated: false },
    { id: '2', name: 'B', role: 'undercover', eliminated: false },
    { id: '3', name: 'C', role: 'white', eliminated: true },
  ];
  assert.equal(evaluateWinner(players)?.side, 'undercover');
  assert.equal(evaluateWinner(players.map(player => player.role === 'white' ? { ...player, eliminated: false } : player.role === 'undercover' ? { ...player, eliminated: true } : player))?.side, 'white');
  assert.equal(evaluateWinner(players.map(player => ({ ...player, eliminated: player.role !== 'civilian' })))?.side, 'civilians');
});

test('a game can be ended in any active phase without declaring a winner', () => {
  const handoff = create();
  const revealed = revealWord(handoff);
  let speaking = handoff;
  for (let i = 0; i < speaking.players.length; i++) speaking = hideAndPass(revealWord(speaking), random);
  const discussion = toDiscussion();
  const guess = eliminate(discussion, role(discussion, 'white').id);
  for (const game of [handoff, revealed, speaking, discussion, guess]) {
    const ended = endGame(game);
    assert.equal(ended.phase, 'finished');
    assert.deepEqual(ended.result, { side: 'none', reason: 'abandoned' });
    assert.equal(ended.guesserId, null);
    assert.deepEqual(ended.players, game.players);
    assert.equal(endGame(ended), ended);
    assert.equal(revealWord(ended), ended);
    assert.equal(judgeGuess(ended, true), ended);
  }
  const won = judgeGuess(guess, true);
  assert.equal(endGame(won), won);
});
