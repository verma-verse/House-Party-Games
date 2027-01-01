import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameSettings, NightStep, Room } from '../shared/mafia.ts';
import { DEFAULT_SETTINGS, GAME_START_BUFFER_MS, MIN_PLAYERS, NIGHT_START_BUFFER_MS, ROLE_ANNOUNCEMENT_WINDOW_MS, ACTION_CONFIRMATION_MS } from '../shared/mafia.ts';
import {
  advanceClock,
  applyCommand,
  claimHostIfMissing,
  createRoom,
  handleDisconnect,
  handleReconnect,
  joinRoom,
  project,
  validateSettings,
} from '../worker/mafia-engine.ts';

const fixedRandom = () => 0.37;

function makeRoom(count = 5, settings: GameSettings = { ...DEFAULT_SETTINGS }) {
  const room = createRoom('ABC234', 'Host', 0);
  for (let index = 1; index < count; index++) joinRoom(room, 'Player ' + index, index);
  room.settings = { ...settings };
  const online = new Set(room.players.map(player => player.id));
  for (const player of room.players) applyCommand(room, player.id, { type: 'READY', ready: true }, 10, online, fixedRandom);
  return { room, online };
}

function setRoles(room: Room, roleByIndex: Array<NonNullable<Room['players'][number]['role']>>) {
  room.players.forEach((player, index) => {
    player.role = roleByIndex[index] ?? 'VILLAGER';
    player.faction = player.role === 'MAFIA'
      ? 'MAFIA'
      : player.role === 'WITCH' || player.role === 'SUICIDE_BOMBER'
        ? 'INDEPENDENT'
        : 'TOWN';
    player.winContribution = player.role === 'MAFIA' ? 'MAFIA' : 'NON_MAFIA';
    player.abilityStatus = player.role === 'VILLAGER' ? 'INACTIVE' : 'AVAILABLE';
    player.alive = true;
    player.publiclyRevealed = false;
    delete player.investigationResult;
  });
}

function setNight(room: Room, step: NightStep, now = 100, deadline = 10_000) {
  room.phase = 'night';
  room.night = {
    number: 1,
    step,
    status: 'active',
    stageStartedAt: now,
    deadline,
    transitionAt: null,
    mafiaVotes: {},
    mafiaFinalized: false,
  };
  room.discussion = undefined;
}

function advanceRoleCall(room: Room, online: Set<string>, now: number) {
  if (room.night?.status === 'starting' && room.night.transitionAt !== null) {
    advanceClock(room, room.night.transitionAt, online, fixedRandom);
  }
  if (room.night?.status === 'opening' && room.night.transitionAt !== null) {
    advanceClock(room, room.night.transitionAt, online, fixedRandom);
  }
  if (room.night?.status === 'announcing') {
    room.night.status = 'active';
    room.night.deadline = now + room.settings.nightActionSeconds * 1000;
    room.night.transitionAt = null;
  }
}
test('role configuration enforces player count, optional-role minimums and one Villager', () => {
  assert.doesNotThrow(() => validateSettings({ ...DEFAULT_SETTINGS, mafiaCount: 1 }, 5));
  assert.doesNotThrow(() => validateSettings({ ...DEFAULT_SETTINGS, nightActionSeconds: 10.5, discussionMinutes: 1.25 }, 8));
  assert.throws(() => validateSettings({ ...DEFAULT_SETTINGS, includeWitch: true }, 6), /at least 7/);
  assert.throws(() => validateSettings({ ...DEFAULT_SETTINGS, includeSuicideBomber: true }, 7), /at least 8/);
  assert.throws(() => validateSettings({ ...DEFAULT_SETTINGS, mafiaCount: 3 }, 5), /Villager/);
  assert.throws(() => validateSettings({ ...DEFAULT_SETTINGS, nightActionSeconds: 9 }, 8), /10 and 45/);
  assert.throws(() => validateSettings({ ...DEFAULT_SETTINGS, discussionMinutes: 6 }, 8), /1 and 5/);
});

test('start assigns exactly the configured roles and leaves at least one Villager', () => {
  const settings = { ...DEFAULT_SETTINGS, mafiaCount: 2, includeWitch: true, includeSuicideBomber: true };
  const { room, online } = makeRoom(8, settings);
  applyCommand(room, room.hostId, { type: 'START' }, 20, online, fixedRandom);
  const count = (role: string) => room.players.filter(player => player.role === role).length;
  assert.equal(count('MAFIA'), 2);
  assert.equal(count('DOCTOR'), 1);
  assert.equal(count('DETECTIVE'), 1);
  assert.equal(count('WITCH'), 1);
  assert.equal(count('SUICIDE_BOMBER'), 1);
  assert.equal(count('VILLAGER'), 2);
  const witch = room.players.find(player => player.role === 'WITCH')!;
  const bomber = room.players.find(player => player.role === 'SUICIDE_BOMBER')!;
  const villagers = room.players.filter(player => player.role === 'VILLAGER');
  assert.equal(witch.faction, 'INDEPENDENT');
  assert.equal(witch.winContribution, 'NON_MAFIA');
  assert.equal(bomber.faction, 'INDEPENDENT');
  assert.equal(bomber.winContribution, 'NON_MAFIA');
  assert.ok(villagers.every(player => player.abilityStatus === 'INACTIVE'));
  assert.ok(room.players.filter(player => player.role !== 'VILLAGER').every(player => player.abilityStatus === 'AVAILABLE'));
  assert.equal(room.phase, 'night');
});

test('night one uses a 4.5-second game-start buffer, 3-second eyes-closed buffer, then 3-second role announcement window', () => {
  const { room, online } = makeRoom(5);
  applyCommand(room, room.hostId, { type: 'START' }, 20, online, fixedRandom);
  assert.equal(room.night?.status, 'starting');
  assert.equal(room.night?.transitionAt, 20 + GAME_START_BUFFER_MS);
  assert.equal(room.night?.deadline, null);
  assert.equal(room.publicEvents.some(event => event.type === 'NIGHT_STARTED'), false);
  assert.equal(room.publicEvents.some(event => event.type === 'ROLE_WAKE'), false);
  assert.equal(advanceClock(room, 20 + GAME_START_BUFFER_MS - 1, online, fixedRandom), false);
  assert.equal(advanceClock(room, 20 + GAME_START_BUFFER_MS, online, fixedRandom), true);

  const nightStart = 20 + GAME_START_BUFFER_MS;
  assert.equal(room.night?.status, 'opening');
  assert.equal(room.night?.transitionAt, nightStart + NIGHT_START_BUFFER_MS);
  assert.equal(room.night?.deadline, null);
  assert.ok(room.publicEvents.some(event => event.type === 'NIGHT_STARTED' && event.night === 1));
  assert.equal(room.publicEvents.some(event => event.type === 'ROLE_WAKE'), false);
  assert.equal(advanceClock(room, nightStart + NIGHT_START_BUFFER_MS - 1, online, fixedRandom), false);
  assert.equal(advanceClock(room, nightStart + NIGHT_START_BUFFER_MS, online, fixedRandom), true);

  const roleCallStart = nightStart + NIGHT_START_BUFFER_MS;
  assert.equal(room.night?.step, 'MAFIA', 'unconfigured Witch is skipped');
  assert.equal(room.night?.status, 'announcing');
  assert.equal(room.night?.deadline, null);
  assert.equal(room.night?.transitionAt, roleCallStart + ROLE_ANNOUNCEMENT_WINDOW_MS);
  assert.ok(room.publicEvents.some(event => event.type === 'ROLE_WAKE' && event.role === 'MAFIA'));
  const actionStart = roleCallStart + ROLE_ANNOUNCEMENT_WINDOW_MS;
  assert.equal(advanceClock(room, actionStart - 1, online, fixedRandom), false);
  assert.equal(advanceClock(room, actionStart, online, fixedRandom), true);
  assert.equal(room.night?.status, 'active');
  assert.equal(room.night?.deadline, actionStart + 30_000);
});
test('a delayed server alarm starts a fresh role announcement window when the call is published', () => {
  const { room, online } = makeRoom(5);
  applyCommand(room, room.hostId, { type: 'START' }, 20, online, fixedRandom);

  const nightStart = 20 + GAME_START_BUFFER_MS;
  assert.equal(advanceClock(room, nightStart, online, fixedRandom), true);
  assert.equal(room.night?.status, 'opening');

  const lateOpeningAlarm = nightStart + NIGHT_START_BUFFER_MS + 2_000;
  assert.equal(advanceClock(room, lateOpeningAlarm, online, fixedRandom), true);
  assert.equal(room.night?.status, 'announcing');
  assert.equal(room.night?.transitionAt, lateOpeningAlarm + ROLE_ANNOUNCEMENT_WINDOW_MS);

  const roleCallEnd = lateOpeningAlarm + ROLE_ANNOUNCEMENT_WINDOW_MS;
  assert.equal(advanceClock(room, roleCallEnd, online, fixedRandom), true);
  assert.equal(room.night?.status, 'active');
  assert.equal(room.night?.deadline, roleCallEnd + 30_000);
});
test('an eliminated but configured role is announced, sleeps, then uses the inactive-role delay', () => {
  const { room, online } = makeRoom(7, { ...DEFAULT_SETTINGS, includeWitch: true });
  setRoles(room, ['MAFIA', 'WITCH', 'DETECTIVE', 'DOCTOR', 'VILLAGER', 'VILLAGER', 'VILLAGER']);
  const witch = room.players.find(player => player.role === 'WITCH')!;
  witch.alive = false;
  room.phase = 'discussion';
  room.discussion = { startedAt: 50, warningDeadline: 100_000, warningSent: false, votes: {}, bomberUsed: false };
  applyCommand(room, room.hostId, { type: 'PROCEED' }, 500, online, fixedRandom);
  advanceClock(room, 500 + NIGHT_START_BUFFER_MS, online, fixedRandom);
  assert.equal(room.night?.step, 'WITCH');
  assert.equal(room.night?.status, 'announcing');
  const wakeWindowEnd = room.night!.transitionAt!;
  advanceClock(room, wakeWindowEnd, online, fixedRandom);
  assert.equal(room.night?.status, 'inactive');
  assert.ok(room.publicEvents.some(event => event.type === 'ROLE_SLEEP' && event.role === 'WITCH'));
  assert.equal(room.night!.transitionAt! - wakeWindowEnd, 5_000 + Math.floor(0.37 * 10_001));
});
test('Detective feedback is privately available immediately after target selection, including Witch nullification', () => {
  const { room, online } = makeRoom(5);
  setRoles(room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER']);
  setNight(room, 'DETECTIVE');
  const [mafia, , detective] = room.players;

  applyCommand(room, detective.id, { type: 'NIGHT_ACTION', targetId: mafia.id }, 200, online);
  assert.equal(room.night?.step, 'DETECTIVE', 'the night has not yet advanced to Doctor');
  assert.equal(detective.investigationResult, 'MAFIA');
  assert.equal(project(room, detective.id, online, 201).myInvestigationResult, 'MAFIA');
  assert.equal(project(room, mafia.id, online, 201).myInvestigationResult, undefined);

  const nullified = makeRoom(5);
  setRoles(nullified.room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER']);
  setNight(nullified.room, 'DETECTIVE');
  const [nullifiedMafia, , nullifiedDetective] = nullified.room.players;
  nullified.room.night!.witchTargetId = nullifiedDetective.id;
  applyCommand(nullified.room, nullifiedDetective.id, { type: 'NIGHT_ACTION', targetId: nullifiedMafia.id }, 200, nullified.online);
  assert.equal(nullifiedDetective.investigationResult, 'NULLIFIED');
  assert.equal(project(nullified.room, nullifiedDetective.id, nullified.online, 201).myInvestigationResult, 'NULLIFIED');
  assert.equal(project(nullified.room, nullifiedMafia.id, nullified.online, 201).myInvestigationResult, undefined);
});

test('Witch and Bomber remain Independent while counting as non-Mafia for parity', () => {
  const settings = { ...DEFAULT_SETTINGS, mafiaCount: 1, includeWitch: true, includeSuicideBomber: true };
  const first = makeRoom(8, settings);
  setRoles(first.room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'WITCH', 'SUICIDE_BOMBER', 'VILLAGER', 'VILLAGER', 'VILLAGER']);
  first.room.players.forEach((player, index) => { player.alive = index === 0 || index === 3 || index === 4; });
  first.room.phase = 'discussion';
  first.room.discussion = { startedAt: 50, warningDeadline: 100_000, warningSent: false, votes: {}, bomberUsed: false };
  applyCommand(first.room, first.room.hostId, { type: 'PROCEED' }, 100, first.online, fixedRandom);
  assert.equal(first.room.phase, 'night', 'one Mafia versus a living Witch and Bomber is not parity');

  const second = makeRoom(8, settings);
  setRoles(second.room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'WITCH', 'SUICIDE_BOMBER', 'VILLAGER', 'VILLAGER', 'VILLAGER']);
  second.room.players.forEach((player, index) => { player.alive = index === 0 || index === 3; });
  second.room.phase = 'discussion';
  second.room.discussion = { startedAt: 50, warningDeadline: 100_000, warningSent: false, votes: {}, bomberUsed: false };
  applyCommand(second.room, second.room.hostId, { type: 'PROCEED' }, 100, second.online, fixedRandom);
  assert.equal(second.room.phase, 'game_over', 'one Mafia reaches parity with one living Independent character');
  assert.equal(second.room.winner, 'MAFIA');
});

test('changing any setting clears every player ready state', () => {
  const { room, online } = makeRoom(5);
  assert.ok(room.players.every(player => player.ready));
  applyCommand(room, room.hostId, { type: 'CONFIGURE', settings: { ...room.settings, nightActionSeconds: 31 } }, 50, online);
  assert.ok(room.players.every(player => !player.ready));
});

test('Mafia finalization requires a unique plurality, not an absolute majority', () => {
  const { room, online } = makeRoom(7, { ...DEFAULT_SETTINGS, mafiaCount: 3 });
  setRoles(room, ['MAFIA', 'MAFIA', 'MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER']);
  setNight(room, 'MAFIA');
  const [mafiaA, mafiaB, mafiaC] = room.players.slice(0, 3);
  const targetA = room.players[3];
  const targetB = room.players[4];

  applyCommand(room, mafiaA.id, { type: 'MAFIA_VOTE', targetId: targetA.id }, 200, online);
  applyCommand(room, mafiaA.id, { type: 'MAFIA_VOTE', targetId: targetB.id }, 201, online);
  applyCommand(room, mafiaA.id, { type: 'MAFIA_VOTE', targetId: targetA.id }, 202, online);
  applyCommand(room, mafiaB.id, { type: 'MAFIA_VOTE', targetId: targetB.id }, 203, online);
  assert.ok(project(room, mafiaA.id, online, 204).night?.mafiaTally, 'Mafia sees the aggregate team tally');
  assert.equal(project(room, room.players[5].id, online, 204).night?.mafiaTally, undefined, 'Town never sees the Mafia tally');
  assert.equal(project(room, mafiaA.id, online, 204).night?.canFinalizeKill, false);
  assert.throws(() => applyCommand(room, mafiaA.id, { type: 'FINALIZE_KILL' }, 203, online), /unique highest vote/);

  applyCommand(room, mafiaC.id, { type: 'MAFIA_VOTE', targetId: targetA.id }, 205, online);
  const privateView = project(room, mafiaA.id, online, 206);
  assert.equal(privateView.night?.canFinalizeKill, true);
  assert.deepEqual(privateView.night?.mafiaTally, [
    { targetId: targetA.id, count: 2 },
    { targetId: targetB.id, count: 1 },
  ]);

  applyCommand(room, mafiaB.id, { type: 'FINALIZE_KILL' }, 207, online);
  assert.equal(room.night?.mafiaTargetId, targetA.id);
  assert.equal(room.night?.mafiaFinalized, true);
  assert.equal(room.night?.status, 'confirming');
  assert.equal(room.previousTargets.MAFIA, targetA.id);
  assert.throws(() => applyCommand(room, mafiaA.id, { type: 'MAFIA_VOTE', targetId: targetB.id }, 208, online), /not open|finalized/i);
});

test('one submitted Mafia vote is enough for a unique leader under the initial no-quorum rule', () => {
  const { room, online } = makeRoom(6, { ...DEFAULT_SETTINGS, mafiaCount: 2 });
  setRoles(room, ['MAFIA', 'MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER']);
  setNight(room, 'MAFIA');
  const mafia = room.players[0];
  const target = room.players[2];
  applyCommand(room, mafia.id, { type: 'MAFIA_VOTE', targetId: target.id }, 300, online);
  assert.equal(project(room, mafia.id, online, 301).night?.canFinalizeKill, true);
  applyCommand(room, mafia.id, { type: 'FINALIZE_KILL' }, 302, online);
  assert.equal(room.night?.mafiaTargetId, target.id);
});

test('Mafia timeout emits its sleep cue and uses the same 3-second transition', () => {
  const { room, online } = makeRoom(6, { ...DEFAULT_SETTINGS, mafiaCount: 2 });
  setRoles(room, ['MAFIA', 'MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER']);
  setNight(room, 'MAFIA', 100, 1_000);
  const mafia = room.players[0];
  const target = room.players[2];
  room.previousTargets.MAFIA = room.players[3].id;
  applyCommand(room, mafia.id, { type: 'MAFIA_VOTE', targetId: target.id }, 200, online);
  assert.equal(advanceClock(room, 1_000, online, fixedRandom), true);
  assert.equal(room.night?.status, 'confirming');
  assert.equal(room.night?.transitionAt, 1_000 + ACTION_CONFIRMATION_MS);
  assert.ok(room.publicEvents.some(event => event.type === 'ROLE_SLEEP' && event.role === 'MAFIA'));
  assert.equal(room.previousTargets.MAFIA, room.players[3].id, 'the previous target is retained until the sleep transition completes');
  advanceClock(room, 1_000 + ACTION_CONFIRMATION_MS, online, fixedRandom);
  assert.equal(room.previousTargets.MAFIA, undefined, 'an unfinalized plurality is not retained as a previous-night target');
  assert.equal(room.night?.step, 'DETECTIVE');
  assert.equal(room.night?.status, 'announcing');
});
test('night order applies Witch nullification to Mafia, while Detective self-result is Not Mafia', () => {
  const { room, online } = makeRoom(5, { ...DEFAULT_SETTINGS, includeWitch: true });
  setRoles(room, ['MAFIA', 'WITCH', 'DETECTIVE', 'DOCTOR', 'VILLAGER']);
  setNight(room, 'WITCH', 100, 10_000);
  const [mafia, witch, detective, doctor, villager] = room.players;

  applyCommand(room, witch.id, { type: 'NIGHT_ACTION', targetId: mafia.id }, 200, online);
  advanceClock(room, 3_200, online, fixedRandom);
  assert.equal(room.night?.step, 'MAFIA');
  advanceRoleCall(room, online, 3_200);

  applyCommand(room, mafia.id, { type: 'MAFIA_VOTE', targetId: villager.id }, 3_300, online);
  applyCommand(room, mafia.id, { type: 'FINALIZE_KILL' }, 3_301, online);
  advanceClock(room, 6_301, online, fixedRandom);
  assert.equal(room.night?.step, 'DETECTIVE');
  advanceRoleCall(room, online, 6_301);

  applyCommand(room, detective.id, { type: 'NIGHT_ACTION', targetId: detective.id }, 6_400, online);
  advanceClock(room, 9_400, online, fixedRandom);
  assert.equal(room.night?.step, 'DOCTOR');
  advanceRoleCall(room, online, 9_400);

  applyCommand(room, doctor.id, { type: 'NIGHT_ACTION', targetId: villager.id }, 9_500, online);
  advanceClock(room, 12_500, online, fixedRandom);

  assert.equal(villager.alive, true, "Witch spelling Mafia suppresses the whole team's kill");
  assert.equal(detective.investigationResult, 'NOT_MAFIA');
  assert.equal(witch.abilityStatus, 'USED');
  assert.equal(mafia.abilityStatus, 'NULLIFIED');
  assert.equal(detective.abilityStatus, 'USED');
  assert.equal(doctor.abilityStatus, 'USED');
  assert.equal(project(room, detective.id, online, 12_501).myInvestigationResult, 'NOT_MAFIA');
  assert.equal(project(room, doctor.id, online, 12_501).myInvestigationResult, undefined);
  assert.equal(room.phase, 'discussion');
});

test('spelling a Villager does not cancel Doctor protection applied to that Villager', () => {
  const { room, online } = makeRoom(7, { ...DEFAULT_SETTINGS, includeWitch: true });
  setRoles(room, ['MAFIA', 'WITCH', 'DETECTIVE', 'DOCTOR', 'VILLAGER', 'VILLAGER', 'VILLAGER']);
  setNight(room, 'WITCH', 100, 60_000);
  const [mafia, witch, detective, doctor, , , victim] = room.players;

  applyCommand(room, witch.id, { type: 'NIGHT_ACTION', targetId: victim.id }, 200, online);
  advanceClock(room, 3_200, online, fixedRandom);
  advanceRoleCall(room, online, 3_200);
  applyCommand(room, mafia.id, { type: 'MAFIA_VOTE', targetId: victim.id }, 3_300, online);
  applyCommand(room, mafia.id, { type: 'FINALIZE_KILL' }, 3_301, online);
  advanceClock(room, 6_301, online, fixedRandom);
  advanceRoleCall(room, online, 6_301);
  applyCommand(room, detective.id, { type: 'NIGHT_ACTION', targetId: mafia.id }, 6_400, online);
  advanceClock(room, 9_400, online, fixedRandom);
  advanceRoleCall(room, online, 9_400);
  applyCommand(room, doctor.id, { type: 'NIGHT_ACTION', targetId: victim.id }, 9_500, online);
  advanceClock(room, 12_500, online, fixedRandom);

  assert.equal(victim.alive, true, 'Witch affects the target role only; Doctor protection still resolves');
  assert.equal(doctor.abilityStatus, 'USED');
});

test('Witch spelling Doctor silently disables protection', () => {
  const { room, online } = makeRoom(5, { ...DEFAULT_SETTINGS, includeWitch: true });
  setRoles(room, ['MAFIA', 'WITCH', 'DETECTIVE', 'DOCTOR', 'VILLAGER']);
  setNight(room, 'WITCH', 100, 10_000);
  const [mafia, witch, detective, doctor, villager] = room.players;

  applyCommand(room, witch.id, { type: 'NIGHT_ACTION', targetId: doctor.id }, 200, online);
  advanceClock(room, 3_200, online, fixedRandom);
  advanceRoleCall(room, online, 3_200);
  applyCommand(room, mafia.id, { type: 'MAFIA_VOTE', targetId: villager.id }, 3_300, online);
  applyCommand(room, mafia.id, { type: 'FINALIZE_KILL' }, 3_301, online);
  advanceClock(room, 6_301, online, fixedRandom);
  advanceRoleCall(room, online, 6_301);
  applyCommand(room, detective.id, { type: 'NIGHT_ACTION', targetId: mafia.id }, 6_400, online);
  advanceClock(room, 9_400, online, fixedRandom);
  advanceRoleCall(room, online, 9_400);
  applyCommand(room, doctor.id, { type: 'NIGHT_ACTION', targetId: villager.id }, 9_500, online);
  advanceClock(room, 12_500, online, fixedRandom);

  assert.equal(villager.alive, false, 'The save does not work when Doctor is spelled');
  assert.equal(doctor.abilityStatus, 'NULLIFIED');
  assert.equal(doctor.investigationResult, undefined);
});

test('a Detective who is spelled receives private nullification feedback even without submitting a target', () => {
  const { room, online } = makeRoom(5);
  setRoles(room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER']);
  const detective = room.players[2];
  setNight(room, 'DOCTOR', 100, 1_000);
  room.night!.witchTargetId = detective.id;

  advanceClock(room, 1_000, online, fixedRandom);
  advanceClock(room, 1_000 + ACTION_CONFIRMATION_MS, online, fixedRandom);

  assert.equal(detective.abilityStatus, 'NULLIFIED');
  assert.equal(detective.investigationResult, 'NULLIFIED');
  assert.equal(project(room, detective.id, online, 1_001).myInvestigationResult, 'NULLIFIED');
  assert.equal(project(room, room.players[3].id, online, 1_001).myInvestigationResult, undefined);
});

test('consecutive target restriction is validated by the engine, including Mafia team target', () => {
  const { room, online } = makeRoom(6, { ...DEFAULT_SETTINGS, mafiaCount: 1, restrictConsecutiveTargets: true });
  setRoles(room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER', 'VILLAGER']);
  const [mafia, , , target] = room.players;
  room.previousTargets.MAFIA = target.id;
  setNight(room, 'MAFIA');
  assert.throws(() => applyCommand(room, mafia.id, { type: 'MAFIA_VOTE', targetId: target.id }, 200, online), /consecutive nights/);
});

test('Suicide Bomber reveals only themselves, removes their own vote and the target vote, and keeps discussion alive', () => {
  const { room, online } = makeRoom(5);
  setRoles(room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'SUICIDE_BOMBER', 'VILLAGER']);
  room.phase = 'discussion';
  room.discussion = {
    startedAt: 100,
    warningDeadline: 60_100,
    warningSent: false,
    votes: {
      [room.players[0].id]: room.players[3].id,
      [room.players[1].id]: room.players[3].id,
      [room.players[2].id]: room.players[3].id,
      [room.players[3].id]: room.players[2].id,
      [room.players[4].id]: room.players[3].id,
    },
    bomberUsed: false,
  };
  const bomber = room.players[3];
  const target = room.players[4];
  applyCommand(room, bomber.id, { type: 'DETONATE', targetId: target.id }, 500, online);

  assert.equal(bomber.alive, false);
  assert.equal(bomber.publiclyRevealed, true);
  assert.equal(target.alive, false);
  assert.equal(room.discussion?.warningDeadline, 60_100);
  assert.equal(room.discussion?.votes[bomber.id], undefined);
  assert.equal(room.discussion?.votes[target.id], undefined);
  assert.equal(room.discussion?.votes[room.players[2].id], bomber.id, 'a living player\'s ballot remains even when it targets the Bomber');
  assert.equal(room.phase, 'discussion');
  assert.equal(room.discussion?.votes[room.players[0].id], bomber.id);
  assert.equal(room.discussion?.votes[room.players[1].id], bomber.id);
  applyCommand(room, room.hostId, { type: 'PROCEED' }, 600, online, fixedRandom);
  assert.equal(room.phase, 'night');
  assert.equal(room.players.slice(0, 3).every(player => player.alive), true, 'ballots for the already-dead Bomber do not eliminate someone else');
  assert.ok(room.publicEvents.some(event => event.type === 'NO_ELIMINATION'));
  const observerView = project(room, room.players[0].id, online, 601);
  assert.equal(observerView.players.find(p => p.id === bomber.id)?.role, 'SUICIDE_BOMBER');
  assert.equal(observerView.players.find(p => p.id === target.id)?.role, undefined);
});

test('discussion requires strict majority of all living players, not just votes cast', () => {
  const { room, online } = makeRoom(8);
  setRoles(room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER']);
  room.phase = 'discussion';
  room.discussion = { startedAt: 100, warningDeadline: 120_100, warningSent: false, votes: {}, bomberUsed: false };
  const target = room.players[0];
  for (let index = 1; index <= 4; index++) {
    applyCommand(room, room.players[index].id, { type: 'DISCUSSION_VOTE', targetId: target.id }, 200 + index, online);
  }
  applyCommand(room, room.hostId, { type: 'PROCEED' }, 300, online, fixedRandom);
  assert.equal(target.alive, true, 'Four of eight is not a strict majority');
  assert.equal(room.phase, 'night');
  assert.ok(room.publicEvents.some(event => event.type === 'NO_ELIMINATION'));
});

test('host keeps Proceed control after elimination; host handover happens after reconnect grace', () => {
  const { room, online } = makeRoom(5);
  setRoles(room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER']);
  room.players[0].alive = false;
  room.phase = 'discussion';
  room.discussion = { startedAt: 100, warningDeadline: 120_100, warningSent: false, votes: {}, bomberUsed: false };
  assert.equal(project(room, room.hostId, online, 200).canProceed, true);

  const hostId = room.hostId;
  handleDisconnect(room, hostId, 1_000);
  assert.equal(advanceClock(room, 30_999, new Set(room.players.slice(1).map(p => p.id)), fixedRandom), false);
  assert.equal(room.hostId, hostId);
  assert.equal(advanceClock(room, 31_000, new Set(room.players.slice(1).map(p => p.id)), fixedRandom), true);
  assert.equal(room.hostId, room.players[1].id);
  assert.ok(room.formerHostIds.includes(hostId));
  handleReconnect(room, hostId);
  assert.equal(room.hostId, room.players[1].id, 'A former host cannot reclaim host after handover');
});

test('host leaving between games transfers to earliest connected player or first reconnecting player', () => {
  const { room, online } = makeRoom(5);
  const oldHost = room.hostId;
  online.delete(oldHost);
  applyCommand(room, oldHost, { type: 'LEAVE' }, 100, online);
  assert.equal(room.players.some(player => player.id === oldHost), false);
  assert.equal(room.hostId, room.players[0].id);

  const timedOut = makeRoom(5);
  const timedOutHost = timedOut.room.hostId;
  for (const player of timedOut.room.players) timedOut.online.delete(player.id);
  handleDisconnect(timedOut.room, timedOutHost, 1_000);
  assert.equal(advanceClock(timedOut.room, 31_000, timedOut.online, fixedRandom), true);
  assert.equal(timedOut.room.hostId, '');
  timedOut.online.add(timedOutHost);
  assert.equal(claimHostIfMissing(timedOut.room, timedOut.online, 31_100), false, 'the former host cannot reclaim after the grace period');
  const laterPlayer = timedOut.room.players[1];
  timedOut.online.add(laterPlayer.id);
  assert.equal(claimHostIfMissing(timedOut.room, timedOut.online, 31_200), true);
  assert.equal(timedOut.room.hostId, laterPlayer.id);

  const second = makeRoom(5);
  const formerHost = second.room.hostId;
  for (const player of second.room.players) second.online.delete(player.id);
  applyCommand(second.room, formerHost, { type: 'LEAVE' }, 100, second.online);
  assert.equal(second.room.hostId, '');
  const reconnecting = second.room.players[0];
  second.online.add(reconnecting.id);
  assert.equal(claimHostIfMissing(second.room, second.online, 200), true);
  assert.equal(second.room.hostId, reconnecting.id);
});

test('players can join between games and rematch resets roles, settings and former-host exclusions', () => {
  const { room, online } = makeRoom(5);
  setRoles(room, ['MAFIA', 'DOCTOR', 'DETECTIVE', 'VILLAGER', 'VILLAGER']);
  room.phase = 'game_over';
  room.winner = 'TOWN';
  room.formerHostIds = [room.players[1].id];

  const newcomer = joinRoom(room, 'New Player', 50);
  assert.equal(newcomer.role, null);
  assert.equal(newcomer.faction, null);
  assert.equal(room.players.length, 6);

  applyCommand(room, room.hostId, { type: 'REMATCH' }, 100, online);
  assert.equal(room.phase, 'lobby');
  assert.equal(room.formerHostIds.length, 0);
  assert.ok(room.players.every(player => player.role === null && player.faction === null && !player.ready));
  assert.deepEqual(room.settings, DEFAULT_SETTINGS);
});

test('absent players do not block a ready connected group from starting', () => {
  const { room, online } = makeRoom(5);
  online.delete(room.players[4].id);
  applyCommand(room, room.hostId, { type: 'START' }, 100, online, fixedRandom);
  assert.equal(room.phase, 'night');
  assert.equal(room.players.length, MIN_PLAYERS);
  assert.equal(room.players[4].alive, true);
});
