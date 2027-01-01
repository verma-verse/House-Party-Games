import {
  ACTION_CONFIRMATION_MS,
  DEFAULT_SETTINGS,
  GAME_START_BUFFER_MS,
  NARRATION_PACK_IDS,
  NIGHT_START_BUFFER_MS,
  ROLE_ANNOUNCEMENT_WINDOW_MS,
  HOST_RECONNECT_GRACE_MS,
  INACTIVE_ROLE_DELAY_MAX_MS,
  INACTIVE_ROLE_DELAY_MIN_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROOM_TTL,
} from '../shared/mafia.ts';
import type {
  CharacterRole,
  Command,
  GameSettings,
  NightState,
  NightStep,
  Player,
  PublicEvent,
  Room,
  Snapshot,
  Winner,
} from '../shared/mafia.ts';

export function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function secureRandom(): number {
  const value = crypto.getRandomValues(new Uint32Array(1))[0];
  return value / 0x1_0000_0000;
}

function playerName(value: unknown): string {
  requireRule(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 32, 'Enter a name of 1–32 characters.');
  return value.trim();
}

function makePlayer(name: unknown, now: number): Player {
  return {
    id: crypto.randomUUID(),
    token: crypto.randomUUID(),
    name: playerName(name),
    joinedAt: now,
    ready: false,
    role: null,
    faction: null,
    winContribution: null,
    abilityStatus: 'INACTIVE',
    alive: true,
    publiclyRevealed: false,
  };
}

export function validateSettings(value: unknown, playerCount: number): GameSettings {
  requireRule(value && typeof value === 'object', 'Invalid game settings.');
  const settings = value as GameSettings;
  requireRule(Number.isInteger(settings.mafiaCount) && settings.mafiaCount >= 1, 'There must be at least one Mafia member.');
  requireRule(typeof settings.includeWitch === 'boolean', 'Choose whether to include the Witch.');
  requireRule(typeof settings.includeSuicideBomber === 'boolean', 'Choose whether to include the Suicide Bomber.');
  requireRule(Number.isFinite(settings.nightActionSeconds) && settings.nightActionSeconds >= 10 && settings.nightActionSeconds <= 45, 'Night action duration must be between 10 and 45 seconds.');
  requireRule(Number.isFinite(settings.discussionMinutes) && settings.discussionMinutes >= 1 && settings.discussionMinutes <= 5, 'Discussion duration must be between 1 and 5 minutes.');
  requireRule(typeof settings.restrictConsecutiveTargets === 'boolean', 'Choose whether to restrict consecutive targets.');
  const narrationPack = settings.narrationPack ?? 'classic';
  requireRule(NARRATION_PACK_IDS.includes(narrationPack), 'Choose a valid God personality pack.');
  requireRule(playerCount >= MIN_PLAYERS && playerCount <= MAX_PLAYERS, 'Mafia supports 5–30 players.');
  requireRule(!settings.includeWitch || playerCount >= 7, 'The Witch can be included only with at least 7 players.');
  requireRule(!settings.includeSuicideBomber || playerCount >= 8, 'The Suicide Bomber can be included only with at least 8 players.');
  const fixedRoles = 2 + Number(settings.includeWitch) + Number(settings.includeSuicideBomber);
  requireRule(settings.mafiaCount <= playerCount - fixedRoles - 1, 'Leave at least one Villager after assigning the other roles.');
  return { ...settings, narrationPack };
}

export function createRoom(code: string, name: unknown, now: number): Room {
  const host = makePlayer(name, now);
  return {
    code,
    hostId: host.id,
    players: [host],
    phase: 'lobby',
    settings: { ...DEFAULT_SETTINGS },
    createdAt: now,
    updatedAt: now,
    expiresAt: now + ROOM_TTL,
    gameId: crypto.randomUUID(),
    nightNumber: 0,
    previousTargets: {},
    formerHostIds: [],
    publicEvents: [],
    nextEventId: 1,
  };
}

export function joinRoom(room: Room, name: unknown, now: number): Player {
  requireRule(room.phase === 'lobby' || room.phase === 'game_over', 'The game has already started. Join between games or reconnect to an existing session.');
  requireRule(room.players.length < MAX_PLAYERS, 'This room is full.');
  const player = makePlayer(name, now);
  requireRule(!room.players.some(p => p.name.toLowerCase() === player.name.toLowerCase()), 'That name is already in use.');
  room.players.push(player);
  room.updatedAt = now;
  room.expiresAt = now + ROOM_TTL;
  return player;
}

type PublicEventDraft = PublicEvent extends infer Event ? Event extends PublicEvent ? Omit<Event, 'id' | 'at'> : never : never;

function emit(room: Room, event: PublicEventDraft, now: number): void {
  room.publicEvents.push({ ...event, id: room.nextEventId++, at: now } as PublicEvent);
  if (room.publicEvents.length > 100) room.publicEvents.splice(0, room.publicEvents.length - 100);
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function factionForRole(role: CharacterRole): 'MAFIA' | 'TOWN' | 'INDEPENDENT' {
  if (role === 'MAFIA') return 'MAFIA';
  if (role === 'WITCH' || role === 'SUICIDE_BOMBER') return 'INDEPENDENT';
  return 'TOWN';
}

function winContributionForRole(role: CharacterRole): 'MAFIA' | 'NON_MAFIA' {
  return role === 'MAFIA' ? 'MAFIA' : 'NON_MAFIA';
}

function hasNightPower(role: CharacterRole): boolean {
  return role === 'MAFIA' || role === 'WITCH' || role === 'DETECTIVE' || role === 'DOCTOR';
}

function assignRoles(room: Room, random: () => number): void {
  const roles: CharacterRole[] = [
    ...Array<CharacterRole>(room.settings.mafiaCount).fill('MAFIA'),
    'DOCTOR',
    'DETECTIVE',
    ...(room.settings.includeWitch ? ['WITCH' as const] : []),
    ...(room.settings.includeSuicideBomber ? ['SUICIDE_BOMBER' as const] : []),
  ];
  while (roles.length < room.players.length) roles.push('VILLAGER');
  const shuffledRoles = shuffled(roles, random);
  room.players.forEach((player, index) => {
    const role = shuffledRoles[index];
    player.role = role;
    player.faction = factionForRole(role);
    player.winContribution = winContributionForRole(role);
    player.abilityStatus = role === 'VILLAGER' ? 'INACTIVE' : 'AVAILABLE';
    player.alive = true;
    player.publiclyRevealed = false;
    delete player.investigationResult;
  });
}

function livingPlayers(room: Room): Player[] {
  return room.players.filter(player => player.alive);
}

function livingRoleHolders(room: Room, role: CharacterRole): Player[] {
  return livingPlayers(room).filter(player => player.role === role);
}

function appendStageStart(room: Room, step: NightStep, now: number): void {
  if (!room.night) return;
  const role = step === 'MAFIA' ? 'MAFIA' : step;
  if (!room.players.some(player => player.role === role)) {
    const order = stageOrder();
    const next = order[order.indexOf(step) + 1];
    if (next) appendStageStart(room, next, now);
    else resolveNight(room, now);
    return;
  }
  room.night.step = step;
  room.night.status = 'announcing';
  room.night.stageStartedAt = now;
  room.night.deadline = null;
  room.night.transitionAt = now + ROLE_ANNOUNCEMENT_WINDOW_MS;
  emit(room, { type: 'ROLE_WAKE', role: step }, now);
}

function beginNight(room: Room, now: number, waitForGameStart = false): void {
  for (const player of livingPlayers(room)) {
    if (player.role && hasNightPower(player.role)) player.abilityStatus = 'AVAILABLE';
  }
  room.phase = 'night';
  room.nightNumber += 1;
  room.discussion = undefined;
  room.night = {
    number: room.nightNumber,
    step: 'WITCH',
    status: waitForGameStart ? 'starting' : 'opening',
    stageStartedAt: now,
    deadline: null,
    transitionAt: now + (waitForGameStart ? GAME_START_BUFFER_MS : NIGHT_START_BUFFER_MS),
    mafiaVotes: {},
    mafiaFinalized: false,
  };
  if (!waitForGameStart) {
    emit(room, { type: 'NIGHT_STARTED', night: room.nightNumber }, now);
  }
}

function stageOrder(): NightStep[] {
  return ['WITCH', 'MAFIA', 'DETECTIVE', 'DOCTOR'];
}

function advanceNightStage(room: Room, now: number): void {
  if (!room.night) return;
  const current = room.night;
  const targetWasSubmitted = current.step === 'WITCH'
    ? Boolean(current.witchTargetId)
    : current.step === 'MAFIA'
      ? Boolean(current.mafiaFinalized && current.mafiaTargetId)
      : current.step === 'DETECTIVE'
        ? Boolean(current.detectiveTargetId)
        : Boolean(current.doctorTargetId);
  if (!targetWasSubmitted) delete room.previousTargets[current.step];
  if (!targetWasSubmitted) {
    const role = current.step === 'MAFIA' ? 'MAFIA' : current.step;
    for (const holder of livingRoleHolders(room, role)) holder.abilityStatus = 'UNUSED';
  }
  const order = stageOrder();
  const next = order[order.indexOf(room.night.step) + 1];
  if (next) appendStageStart(room, next, now);
  else resolveNight(room, now);
}

function uniqueMafiaLeader(votes: Record<string, string>): { targetId: string; count: number } | null {
  const counts = new Map<string, number>();
  Object.values(votes).forEach(targetId => counts.set(targetId, (counts.get(targetId) ?? 0) + 1));
  if (counts.size === 0) return null;
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length > 1 && ranked[0][1] === ranked[1][1]) return null;
  return { targetId: ranked[0][0], count: ranked[0][1] };
}

function checkWinner(room: Room, now: number): Winner | undefined {
  const living = livingPlayers(room);
  const mafia = living.filter(player => player.winContribution === 'MAFIA').length;
  const nonMafia = living.filter(player => player.winContribution === 'NON_MAFIA').length;
  const winner: Winner | undefined = mafia === 0 ? 'TOWN' : mafia >= nonMafia ? 'MAFIA' : undefined;
  if (winner) {
    room.phase = 'game_over';
    room.winner = winner;
    room.night = undefined;
    room.discussion = undefined;
    emit(room, { type: 'GAME_OVER', winner }, now);
  }
  return winner;
}

function resolveNight(room: Room, now: number): void {
  const night = room.night;
  if (!night) return;
  const witchTarget = night.witchTargetId ? room.players.find(p => p.id === night.witchTargetId) : undefined;
  const mafiaWasSpelled = witchTarget?.role === 'MAFIA';
  const detectiveWasSpelled = witchTarget?.role === 'DETECTIVE';
  const doctorWasSpelled = witchTarget?.role === 'DOCTOR';

  const detective = livingRoleHolders(room, 'DETECTIVE')[0];
  // A submitted investigation has already been evaluated and delivered privately.
  // Keep this fallback for a Detective who was spelled but did not submit a target.
  if (detectiveWasSpelled && detective) {
    detective.abilityStatus = 'NULLIFIED';
    detective.investigationResult = 'NULLIFIED';
  }

  if (mafiaWasSpelled) {
    for (const mafia of livingRoleHolders(room, 'MAFIA')) mafia.abilityStatus = 'NULLIFIED';
  }
  if (doctorWasSpelled) {
    for (const doctor of livingRoleHolders(room, 'DOCTOR')) doctor.abilityStatus = 'NULLIFIED';
  }

  let eliminated: Player | undefined;
  if (night.mafiaFinalized && night.mafiaTargetId && !mafiaWasSpelled) {
    const target = room.players.find(p => p.id === night.mafiaTargetId && p.alive);
    const doctorSaved = !doctorWasSpelled && night.doctorTargetId === night.mafiaTargetId;
    if (target && !doctorSaved) {
      target.alive = false;
      eliminated = target;
    }
  }

  room.night = undefined;
  emit(room, { type: 'MORNING', eliminatedPlayerName: eliminated?.name }, now);
  if (eliminated) emit(room, { type: 'PLAYER_ELIMINATED', playerId: eliminated.id, playerName: eliminated.name, cause: 'NIGHT' }, now);
  if (checkWinner(room, now)) return;

  room.phase = 'discussion';
  room.discussion = {
    startedAt: now,
    warningDeadline: now + room.settings.discussionMinutes * 60_000,
    warningSent: false,
    votes: {},
    bomberUsed: false,
  };
  emit(room, { type: 'DISCUSSION_STARTED' }, now);
  room.updatedAt = now;
  room.expiresAt = now + ROOM_TTL;
}

function validateLivingTarget(room: Room, targetId: string): Player {
  const target = room.players.find(player => player.id === targetId && player.alive);
  requireRule(target, 'Choose a player who is still alive.');
  return target;
}

function validateNightTarget(room: Room, step: NightStep, targetId: string, actorId: string): Player {
  const target = validateLivingTarget(room, targetId);
  requireRule(!(step === 'WITCH' && target.id === actorId), 'The Witch cannot target herself.');
  if (room.settings.restrictConsecutiveTargets) {
    requireRule(room.previousTargets[step] !== target.id, 'You cannot select the same target on consecutive nights.');
  }
  return target;
}

function beginConfirmation(room: Room, now: number): void {
  if (!room.night) return;
  room.night.status = 'confirming';
  room.night.deadline = null;
  room.night.transitionAt = now + ACTION_CONFIRMATION_MS;
  emit(room, { type: 'ROLE_SLEEP', role: room.night.step }, now);
}

function startGame(room: Room, now: number, online: Set<string>, random: () => number): void {
  requireRule(room.players.length >= MIN_PLAYERS && room.players.length <= MAX_PLAYERS, 'Mafia supports 5–30 players.');
  const connectedPlayers = room.players.filter(player => online.has(player.id));
  requireRule(connectedPlayers.length > 0, 'At least one player must be connected.');
  requireRule(connectedPlayers.every(player => player.ready), 'Every connected player must be ready before the game starts.');
  room.settings = validateSettings(room.settings, room.players.length);
  assignRoles(room, random);
  room.winner = undefined;
  room.nightNumber = 0;
  room.previousTargets = {};
  room.discussion = undefined;
  emit(room, { type: 'GAME_STARTED' }, now);
  beginNight(room, now, true);
}

function handleDetonation(room: Room, player: Player, targetId: string, now: number): void {
  requireRule(room.phase === 'discussion' && room.discussion, 'The Suicide Bomber can act only during discussion.');
  requireRule(player.role === 'SUICIDE_BOMBER' && player.alive, 'Only a living Suicide Bomber can detonate.');
  requireRule(!room.discussion.bomberUsed, 'The Suicide Bomber ability has already been used.');
  const target = validateLivingTarget(room, targetId);
  requireRule(target.id !== player.id, 'Choose another living player.');
  player.alive = false;
  player.abilityStatus = 'USED';
  player.publiclyRevealed = true;
  target.alive = false;
  room.discussion.bomberUsed = true;
  delete room.discussion.votes[player.id];
  delete room.discussion.votes[target.id];
  emit(room, { type: 'BOMBER_DETONATED', bomberName: player.name, targetName: target.name }, now);
  checkWinner(room, now);
}

function resolveDiscussion(room: Room, now: number): void {
  const discussion = room.discussion;
  if (!discussion) return;
  const living = livingPlayers(room);
  // A living voter's ballot is retained even if its chosen target was eliminated
  // by the Bomber during discussion. Such a ballot simply cannot eliminate that
  // already-dead player a second time.
  const validVotes = Object.entries(discussion.votes).filter(([voterId]) =>
    living.some(player => player.id === voterId));
  const counts = new Map<string, number>();
  validVotes.forEach(([, targetId]) => counts.set(targetId, (counts.get(targetId) ?? 0) + 1));
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const threshold = Math.floor(living.length / 2) + 1;
  let eliminated: Player | undefined;
  if (ranked.length > 0 && ranked[0][1] >= threshold) {
    eliminated = room.players.find(player => player.id === ranked[0][0] && player.alive);
    if (eliminated) {
      eliminated.alive = false;
      emit(room, { type: 'PLAYER_ELIMINATED', playerId: eliminated.id, playerName: eliminated.name, cause: 'VOTE' }, now);
    }
  }
  if (!eliminated) emit(room, { type: 'NO_ELIMINATION' }, now);
  if (checkWinner(room, now)) return;
  beginNight(room, now);
}

export function applyCommand(
  room: Room,
  playerId: string,
  command: Command,
  now: number,
  online: Set<string>,
  random: () => number = secureRandom,
): void {
  const player = room.players.find(candidate => candidate.id === playerId);
  requireRule(player, 'You are no longer in this room.');
  requireRule(command && typeof command === 'object', 'Invalid action.');

  switch (command.type) {
    case 'READY':
      requireRule(room.phase === 'lobby', 'Readiness can be changed only in the lobby.');
      player.ready = command.ready;
      break;
    case 'CONFIGURE': {
      requireRule(playerId === room.hostId && room.phase === 'lobby', 'Only the host can configure the lobby.');
      const next = validateSettings(command.settings, room.players.length);
      const changed = JSON.stringify(next) !== JSON.stringify(room.settings);
      room.settings = next;
      if (changed) room.players.forEach(member => { member.ready = false; });
      break;
    }
    case 'START':
      requireRule(playerId === room.hostId && room.phase === 'lobby', 'Only the host can start the game.');
      startGame(room, now, online, random);
      break;
    case 'NIGHT_ACTION': {
      requireRule(room.phase === 'night' && room.night?.status === 'active', 'There is no active night action.');
      requireRule(room.night.deadline !== null && now < room.night.deadline, 'The night action window has expired.');
      const step = room.night.step;
      const expectedRole: CharacterRole = step === 'MAFIA' ? 'MAFIA' : step;
      requireRule(player.alive && player.role === expectedRole, 'You are not eligible for this night action.');
      requireRule(step !== 'MAFIA', 'Mafia members must vote as a team and finalize the kill.');
      const target = validateNightTarget(room, step, command.targetId, playerId);
      player.abilityStatus = 'USED';
      if (step === 'WITCH') {
        room.night.witchTargetId = target.id;
        room.previousTargets.WITCH = target.id;
      } else if (step === 'DETECTIVE') {
        room.night.detectiveTargetId = target.id;
        room.previousTargets.DETECTIVE = target.id;
        if (room.night.witchTargetId === playerId) {
          player.abilityStatus = 'NULLIFIED';
          player.investigationResult = 'NULLIFIED';
        } else {
          player.investigationResult = target.role === 'MAFIA' ? 'MAFIA' : 'NOT_MAFIA';
        }
      } else if (step === 'DOCTOR') {
        room.night.doctorTargetId = target.id;
        room.previousTargets.DOCTOR = target.id;
      }
      beginConfirmation(room, now);
      break;
    }
    case 'MAFIA_VOTE': {
      requireRule(room.phase === 'night' && room.night?.step === 'MAFIA' && room.night.status === 'active', 'Mafia voting is not open.');
      requireRule(room.night.deadline !== null && now < room.night.deadline, 'The Mafia voting window has expired.');
      requireRule(player.alive && player.role === 'MAFIA', 'Only living Mafia members can vote.');
      const target = validateLivingTarget(room, command.targetId);
      if (room.settings.restrictConsecutiveTargets) {
        requireRule(room.previousTargets.MAFIA !== target.id, 'Mafia cannot select the same target on consecutive nights.');
      }
      requireRule(!room.night.mafiaFinalized, 'The Mafia kill has already been finalized.');
      room.night.mafiaVotes[playerId] = target.id;
      break;
    }
    case 'FINALIZE_KILL': {
      requireRule(room.phase === 'night' && room.night?.step === 'MAFIA' && room.night.status === 'active', 'Mafia cannot finalize a kill now.');
      requireRule(room.night.deadline !== null && now < room.night.deadline, 'The Mafia voting window has expired.');
      requireRule(player.alive && player.role === 'MAFIA', 'Only a living Mafia member can finalize the kill.');
      requireRule(!room.night.mafiaFinalized, 'The Mafia kill has already been finalized.');
      const leader = uniqueMafiaLeader(room.night.mafiaVotes);
      requireRule(leader, 'Finalize Kill is available only when one player has the unique highest vote.');
      room.night.mafiaTargetId = leader.targetId;
      room.night.mafiaFinalized = true;
      for (const mafia of livingRoleHolders(room, 'MAFIA')) mafia.abilityStatus = 'USED';
      room.previousTargets.MAFIA = leader.targetId;
      beginConfirmation(room, now);
      break;
    }
    case 'DISCUSSION_VOTE':
      requireRule(room.phase === 'discussion' && room.discussion, 'Voting is available only during discussion.');
      requireRule(player.alive, 'Eliminated players cannot vote.');
      if (command.targetId === null) delete room.discussion.votes[playerId];
      else {
        validateLivingTarget(room, command.targetId);
        room.discussion.votes[playerId] = command.targetId;
      }
      break;
    case 'DETONATE':
      handleDetonation(room, player, command.targetId, now);
      break;
    case 'PROCEED':
      requireRule(playerId === room.hostId && room.phase === 'discussion', 'Only the host can close discussion and proceed.');
      resolveDiscussion(room, now);
      break;
    case 'REMATCH':
      requireRule(playerId === room.hostId && room.phase === 'game_over', 'Only the host can start a rematch after the game ends.');
      room.phase = 'lobby';
      room.settings = { ...DEFAULT_SETTINGS };
      room.gameId = crypto.randomUUID();
      room.nightNumber = 0;
      room.night = undefined;
      room.discussion = undefined;
      room.winner = undefined;
      room.previousTargets = {};
      room.formerHostIds = [];
      room.publicEvents = [];
      room.players.forEach(member => {
        member.ready = false;
        member.role = null;
        member.faction = null;
        member.winContribution = null;
        member.abilityStatus = 'INACTIVE';
        member.alive = true;
        member.publiclyRevealed = false;
        delete member.investigationResult;
      });
      break;
    case 'REMOVE_PLAYER':
      requireRule(playerId === room.hostId && room.phase === 'lobby', 'Only the host can remove players in the lobby.');
      requireRule(command.playerId !== room.hostId, 'The host cannot remove themselves.');
      requireRule(room.players.some(member => member.id === command.playerId), 'Player not found.');
      room.players = room.players.filter(member => member.id !== command.playerId);
      break;
    case 'LEAVE': {
      requireRule(room.phase === 'lobby' || room.phase === 'game_over', 'During a live game, disconnect to remain an absentee and reconnect later.');
      const wasHost = room.hostId === playerId;
      room.players = room.players.filter(member => member.id !== playerId);
      if (wasHost) {
        const successor = room.players.filter(member => online.has(member.id)).sort((a, b) => a.joinedAt - b.joinedAt)[0];
        room.hostId = successor?.id ?? '';
        if (successor) emit(room, { type: 'HOST_CHANGED', hostId: successor.id, hostName: successor.name }, now);
      }
      break;
    }
    default: {
      const exhaustive: never = command;
      throw new Error('Unsupported command: ' + String(exhaustive));
    }
  }

  room.updatedAt = now;
  room.expiresAt = now + ROOM_TTL;
}

export function handleDisconnect(room: Room, playerId: string, now: number): void {
  if (room.hostId === playerId) room.hostTransferDeadline = now + HOST_RECONNECT_GRACE_MS;
}

export function handleReconnect(room: Room, playerId: string): void {
  if (room.hostId === playerId) delete room.hostTransferDeadline;
}

export function claimHostIfMissing(room: Room, online: Set<string>, now: number): boolean {
  if (room.players.some(player => player.id === room.hostId)) return false;
  const nextHost = room.players
    .filter(player => !room.formerHostIds.includes(player.id) && online.has(player.id))
    .sort((a, b) => a.joinedAt - b.joinedAt)[0];
  if (!nextHost) return false;
  room.hostId = nextHost.id;
  emit(room, { type: 'HOST_CHANGED', hostId: nextHost.id, hostName: nextHost.name }, now);
  return true;
}

export function advanceClock(
  room: Room,
  now: number,
  online: Set<string>,
  random: () => number = secureRandom,
): boolean {
  let changed = false;
  if (room.hostTransferDeadline !== undefined && now >= room.hostTransferDeadline) {
    const formerHostId = room.hostId;
    const nextHost = room.players
      .filter(player => player.id !== formerHostId && !room.formerHostIds.includes(player.id) && online.has(player.id))
      .sort((a, b) => a.joinedAt - b.joinedAt)[0];
    delete room.hostTransferDeadline;
    if (formerHostId && !room.formerHostIds.includes(formerHostId)) room.formerHostIds.push(formerHostId);
    if (nextHost) {
      room.hostId = nextHost.id;
      emit(room, { type: 'HOST_CHANGED', hostId: nextHost.id, hostName: nextHost.name }, now);
    } else room.hostId = '';
    changed = true;
  }

  if (room.phase === 'night' && room.night) {
    // Each new audio window starts when the server actually publishes its announcement;
    // delayed Durable Object alarms therefore cannot consume the window before clients hear it.
    let transitions = 0;
    while (room.phase === 'night' && room.night && transitions++ < 16) {
      const night = room.night;
      const transitionDue = night.transitionAt !== null && now >= night.transitionAt;
      if (night.status === 'starting' && transitionDue) {
        night.status = 'opening';
        night.stageStartedAt = now;
        night.transitionAt = now + NIGHT_START_BUFFER_MS;
        emit(room, { type: 'NIGHT_STARTED', night: night.number }, now);
        changed = true;
        continue;
      }
      if (night.status === 'opening' && transitionDue) {
        // Start the role announcement window when the server actually publishes
        // the role call, so a delayed alarm cannot consume the whole window.
        appendStageStart(room, 'WITCH', now);
        changed = true;
        continue;
      }
      if (night.status === 'announcing' && transitionDue) {
        const transitionAt = now;
        const role = night.step === 'MAFIA' ? 'MAFIA' : night.step;
        if (livingRoleHolders(room, role).length === 0) {
          const range = INACTIVE_ROLE_DELAY_MAX_MS - INACTIVE_ROLE_DELAY_MIN_MS;
          const delay = INACTIVE_ROLE_DELAY_MIN_MS + Math.floor(random() * (range + 1));
          night.status = 'inactive';
          night.deadline = null;
          night.transitionAt = transitionAt + delay;
          emit(room, { type: 'ROLE_SLEEP', role: night.step }, transitionAt);
        } else {
          night.status = 'active';
          night.deadline = transitionAt + room.settings.nightActionSeconds * 1000;
          night.transitionAt = null;
        }
        changed = true;
        continue;
      }
      if ((night.status === 'confirming' || night.status === 'inactive') && transitionDue) {
        advanceNightStage(room, now);
        changed = true;
        continue;
      }
      if (night.status === 'active' && night.deadline !== null && now >= night.deadline) {
        beginConfirmation(room, now);
        changed = true;
        continue;
      }
      break;
    }
  }

  if (room.phase === 'discussion' && room.discussion && !room.discussion.warningSent && now >= room.discussion.warningDeadline) {
    room.discussion.warningSent = true;
    emit(room, { type: 'DISCUSSION_WARNING' }, room.discussion.warningDeadline);
    changed = true;
  }
  if (changed) room.updatedAt = now;
  return changed;
}

export function nextAlarm(room: Room): number {
  const deadlines = [room.expiresAt, room.hostTransferDeadline ?? Infinity];
  if (room.phase === 'night' && room.night) {
    if (room.night.status === 'active' && room.night.deadline !== null) deadlines.push(room.night.deadline);
    if (room.night.transitionAt !== null && ['starting', 'opening', 'announcing', 'confirming', 'inactive'].includes(room.night.status)) deadlines.push(room.night.transitionAt);
  }
  if (room.phase === 'discussion' && room.discussion && !room.discussion.warningSent) deadlines.push(room.discussion.warningDeadline);
  return Math.min(...deadlines);
}

function voteTally(votes: Record<string, string>): Array<{ targetId: string; count: number }> {
  const counts = new Map<string, number>();
  Object.values(votes).forEach(targetId => counts.set(targetId, (counts.get(targetId) ?? 0) + 1));
  return [...counts.entries()].map(([targetId, count]) => ({ targetId, count })).sort((a, b) => b.count - a.count);
}

export function project(room: Room, self: string, online: Set<string>, now: number): Snapshot {
  const me = room.players.find(player => player.id === self);
  requireRule(me, 'Player is not in this room.');
  const isHost = room.hostId === self;
  const isMafia = me.role === 'MAFIA' && me.alive;
  const connected = room.players.filter(player => online.has(player.id));
  let settingsValid = true;
  try { validateSettings(room.settings, room.players.length); } catch { settingsValid = false; }
  const canStart = isHost
    && room.phase === 'lobby'
    && room.players.length >= MIN_PLAYERS
    && room.players.length <= MAX_PLAYERS
    && settingsValid
    && connected.length > 0
    && connected.every(player => player.ready);
  const leader = room.night?.step === 'MAFIA' ? uniqueMafiaLeader(room.night.mafiaVotes) : null;

  return {
    code: room.code,
    self,
    hostId: room.hostId,
    players: room.players.map(player => ({
      id: player.id,
      name: player.name,
      online: online.has(player.id),
      ready: player.ready,
      alive: player.alive,
      ...((room.phase === 'game_over' || player.publiclyRevealed) && player.role ? { role: player.role } : {}),
    })),
    phase: room.phase,
    settings: room.settings,
    gameId: room.gameId,
    nightNumber: room.nightNumber,
    night: room.night ? {
      number: room.night.number,
      step: room.night.step,
      status: room.night.status,
      stageStartedAt: room.night.stageStartedAt,
      deadline: room.night.deadline,
      transitionAt: room.night.transitionAt,
      ...(isMafia && room.night.step === 'MAFIA' ? {
        mafiaTally: voteTally(room.night.mafiaVotes),
        myMafiaVote: room.night.mafiaVotes[self],
        canFinalizeKill: Boolean(leader && room.night.status === 'active' && room.night.deadline !== null && now < room.night.deadline && !room.night.mafiaFinalized),
        previousTargetId: room.previousTargets.MAFIA,
      } : {
        canFinalizeKill: false,
        ...(me.role === room.night.step ? { previousTargetId: room.previousTargets[room.night.step] } : {}),
      }),
    } : undefined,
    discussion: room.discussion ? {
      startedAt: room.discussion.startedAt,
      warningDeadline: room.discussion.warningDeadline,
      warningSent: room.discussion.warningSent,
      myVote: room.discussion.votes[self],
      bomberUsed: room.discussion.bomberUsed,
    } : undefined,
    myRole: me.role ?? undefined,
    myFaction: me.faction ?? undefined,
    myWinContribution: me.winContribution ?? undefined,
    myInvestigationResult: me.investigationResult,
    isHost,
    readyCount: room.players.filter(player => player.ready).length,
    canStart,
    canProceed: isHost && room.phase === 'discussion',
    canDetonate: room.phase === 'discussion' && me.role === 'SUICIDE_BOMBER' && me.alive && !room.discussion?.bomberUsed,
    isAlive: me.alive,
    winner: room.winner,
    serverNow: now,
    publicEvents: room.publicEvents,
  };
}
