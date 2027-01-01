import assert from 'node:assert/strict';
import test from 'node:test';
import { NARRATION_PACK_IDS, type PublicEvent } from '../shared/mafia.ts';
import { isTimeCriticalPublicEvent } from '../src/games/mafia/narration/controller.ts';
import { NARRATION_PACKS } from '../src/games/mafia/narration/packs/index.ts';
import { DEFAULT_NARRATION_CONTEXT, narrationText } from '../src/games/mafia/narration/scripts.ts';
import type { NarrationContext } from '../src/games/mafia/narration/types.ts';

const event = (value: Omit<PublicEvent, 'id' | 'at'>): PublicEvent => ({ ...value, id: 1, at: 0 } as PublicEvent);

const makeCtx = (overrides: Partial<NarrationContext> = {}): NarrationContext => ({
  ...DEFAULT_NARRATION_CONTEXT,
  ...overrides,
  bucketCounts: { ...DEFAULT_NARRATION_CONTEXT.bucketCounts, ...(overrides.bucketCounts ?? {}) },
});

test('game start and night one each produce distinct non-empty narration lines', () => {
  const startLine = narrationText(event({ type: 'GAME_STARTED' }));
  const nightOneLine = narrationText(event({ type: 'NIGHT_STARTED', night: 1 }));
  assert.ok(startLine && NARRATION_PACKS.classic.gameStarted.includes(startLine));
  assert.ok(nightOneLine && NARRATION_PACKS.classic.nightStarted.first.includes(nightOneLine));
});

test('later nights pick from default, late, or endgame pools based on context', () => {
  const nightTwo = narrationText(event({ type: 'NIGHT_STARTED', night: 2 }));
  const lateNight = narrationText(event({ type: 'NIGHT_STARTED', night: 4 }));
  const endgameNight = narrationText(event({ type: 'NIGHT_STARTED', night: 3 }), makeCtx({ isEndgame: true }));
  assert.ok(nightTwo && NARRATION_PACKS.classic.nightStarted.default.includes(nightTwo));
  assert.ok(lateNight && NARRATION_PACKS.classic.nightStarted.late.includes(lateNight));
  assert.ok(endgameNight && NARRATION_PACKS.classic.nightStarted.endgame.includes(endgameNight));
});

test('role wake and sleep scripts are concise public instructions from the active pack', () => {
  const mafiaWake = narrationText(event({ type: 'ROLE_WAKE', role: 'MAFIA' }));
  const doctorSleep = narrationText(event({ type: 'ROLE_SLEEP', role: 'DOCTOR' }));
  const doctorWake = narrationText(event({ type: 'ROLE_WAKE', role: 'DOCTOR' }));
  assert.ok(mafiaWake && NARRATION_PACKS.classic.roleWake.MAFIA.includes(mafiaWake));
  assert.ok(doctorSleep && NARRATION_PACKS.classic.roleSleep.DOCTOR.includes(doctorSleep));
  assert.ok(doctorWake && NARRATION_PACKS.classic.roleWake.DOCTOR.includes(doctorWake));
});

test('all 8 personality packs return non-empty lines and suppress HOST_CHANGED during night', () => {
  for (const packId of NARRATION_PACK_IDS) {
    assert.ok(narrationText(event({ type: 'GAME_STARTED' }), makeCtx(), packId));
    assert.ok(narrationText(event({ type: 'NIGHT_STARTED', night: 1 }), makeCtx(), packId));
    assert.ok(narrationText(event({ type: 'MORNING', eliminatedPlayerName: 'Alice' }), makeCtx({ isFirstBlood: true }), packId)?.includes('Alice'));
    assert.ok(narrationText(event({ type: 'MORNING' }), makeCtx({ peacefulNightStreak: 2 }), packId));
    assert.ok(narrationText(event({ type: 'PLAYER_ELIMINATED', playerId: 'p1', playerName: 'Bob', cause: 'VOTE' }), makeCtx(), packId)?.includes('Bob'));
    assert.equal(narrationText(event({ type: 'PLAYER_ELIMINATED', playerId: 'p1', playerName: 'Bob', cause: 'NIGHT' }), makeCtx(), packId), null);
    assert.equal(narrationText(event({ type: 'HOST_CHANGED', hostId: 'h2', hostName: 'Cara' }), makeCtx({ phase: 'night' }), packId), null);
    assert.ok(narrationText(event({ type: 'HOST_CHANGED', hostId: 'h2', hostName: 'Cara' }), makeCtx({ phase: 'discussion' }), packId)?.includes('Cara'));
    assert.ok(narrationText(event({ type: 'GAME_OVER', winner: 'MAFIA' }), makeCtx(), packId));
  }
});

test('deck selection is deterministic across devices and does not repeat until exhausted', () => {
  const poolSize = NARRATION_PACKS.savage.gameStarted.length;
  const seen = new Set<string>();
  for (let i = 0; i < poolSize; i++) {
    const firstDevice = narrationText(event({ type: 'GAME_STARTED' }), makeCtx({ gameId: 'game-42', bucketCounts: { GAME_STARTED: i } }), 'savage');
    const secondDevice = narrationText(event({ type: 'GAME_STARTED' }), makeCtx({ gameId: 'game-42', bucketCounts: { GAME_STARTED: i } }), 'savage');
    assert.equal(firstDevice, secondDevice);
    assert.ok(firstDevice);
    seen.add(firstDevice);
  }
  assert.equal(seen.size, poolSize);
});

test('night start, role wake and role sleep events have time-critical priority only', () => {
  for (const value of [event({ type: 'NIGHT_STARTED', night: 1 }), event({ type: 'ROLE_WAKE', role: 'WITCH' }), event({ type: 'ROLE_SLEEP', role: 'WITCH' })]) {
    assert.equal(isTimeCriticalPublicEvent(value), true);
  }
  for (const value of [event({ type: 'MORNING' }), event({ type: 'DISCUSSION_STARTED' }), event({ type: 'DISCUSSION_WARNING' }), event({ type: 'NO_ELIMINATION' }), event({ type: 'GAME_OVER', winner: 'TOWN' }), event({ type: 'HOST_CHANGED', hostId: 'host', hostName: 'Host' })]) {
    assert.equal(isTimeCriticalPublicEvent(value), false);
  }
});
