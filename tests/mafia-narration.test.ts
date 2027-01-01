import assert from 'node:assert/strict';
import test from 'node:test';
import type { PublicEvent } from '../shared/mafia.ts';
import { isTimeCriticalPublicEvent } from '../src/games/mafia/narration/controller.ts';
import { narrationText } from '../src/games/mafia/narration/scripts.ts';
const event = (value: Omit<PublicEvent, 'id' | 'at'>): PublicEvent => ({ ...value, id: 1, at: 0 } as PublicEvent);

test('night one combines game start and close-eyes narration into a single announcement', () => {
  assert.equal(narrationText(event({ type: 'GAME_STARTED' })), null);
  assert.equal(narrationText(event({ type: 'NIGHT_STARTED', night: 1 })), 'The game is beginning. Everyone, close your eyes.');
});
test('later nights announce close-eyes separately from the first role call', () => {
  assert.equal(narrationText(event({ type: 'NIGHT_STARTED', night: 2 })), 'Night has fallen. Everyone, close your eyes.');
});
test('role wake and sleep scripts are concise public instructions', () => {
  assert.equal(narrationText(event({ type: 'ROLE_WAKE', role: 'MAFIA' })), 'Mafia, wake up. Choose and finalize your target.');
  assert.equal(narrationText(event({ type: 'ROLE_SLEEP', role: 'DOCTOR' })), 'Doctor, go to sleep.');
  assert.equal(narrationText(event({ type: 'ROLE_WAKE', role: 'DOCTOR' })), 'Doctor, wake up. Protect one player.');
});
test('night start, role wake and role sleep events have time-critical priority only', () => {
  for (const value of [event({type:'NIGHT_STARTED',night:1}),event({type:'ROLE_WAKE',role:'WITCH'}),event({type:'ROLE_SLEEP',role:'WITCH'})]) assert.equal(isTimeCriticalPublicEvent(value), true);
  for (const value of [event({type:'MORNING'}),event({type:'DISCUSSION_STARTED'}),event({type:'DISCUSSION_WARNING'}),event({type:'NO_ELIMINATION'}),event({type:'GAME_OVER',winner:'TOWN'}),event({type:'HOST_CHANGED',hostId:'host',hostName:'Host'})]) assert.equal(isTimeCriticalPublicEvent(value), false);
});
