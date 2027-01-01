import { DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, MODES, ROOM_TTL } from '../shared/fishbowl.ts';
import type { Command, Player, Room, Settings, Snapshot, Team } from '../shared/fishbowl.ts';

export function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function makePlayer(name: unknown): Player {
  requireRule(typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 32, 'Enter a name of 1–32 characters.');
  return { id: crypto.randomUUID(), token: crypto.randomUUID(), name: name.trim() };
}
export function validateSettings(value: unknown): Settings {
  requireRule(value && typeof value === 'object', 'Invalid settings.');
  const settings = value as Settings;
  requireRule(Number.isInteger(settings.cardsPerPlayer) && settings.cardsPerPlayer >= 3 && settings.cardsPerPlayer <= 10, 'Choose 3–10 cards per player.');
  requireRule([30, 60, 90, 120].includes(settings.turnSeconds), 'Choose a valid turn time.');
  requireRule(Array.isArray(settings.modes) && settings.modes.length > 0 && settings.modes.every(mode => MODES.includes(mode)) && new Set(settings.modes).size === settings.modes.length, 'Choose at least one game mode.');
  return { cardsPerPlayer: settings.cardsPerPlayer, turnSeconds: settings.turnSeconds, modes: MODES.filter(mode => settings.modes.includes(mode)) };
}
export function createRoom(code: string, name: unknown, now: number): Room {
  const host = makePlayer(name);
  return { code, hostId: host.id, players: [host], phase: 'lobby', settings: structuredClone(DEFAULT_SETTINGS), expiresAt: now + ROOM_TTL, scores: { blue: 0, green: 0 }, deck: [], rotation: { blue: [], green: [] } };
}
export function joinRoom(room: Room, name: unknown, now: number): Player {
  requireRule(room.phase === 'lobby', 'The game has already started. Only existing players can reconnect.');
  requireRule(room.players.length < MAX_PLAYERS, 'This room is full.');
  const player = makePlayer(name);
  requireRule(!room.players.some(p => p.name.toLowerCase() === player.name.toLowerCase()), 'That name is already in use.');
  room.players.push(player);
  room.expiresAt = now + ROOM_TTL;
  return player;
}

export function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function assignTeams(room: Room): void {
  const players = shuffled(room.players);
  // The larger team is random for odd player counts.
  const blueCount = Math.floor(players.length / 2) + (players.length % 2 && Math.random() < 0.5 ? 1 : 0);
  players.forEach((player, index) => { player.team = index < blueCount ? 'blue' : 'green'; });
}
function otherTeam(team: Team): Team { return team === 'blue' ? 'green' : 'blue'; }
function teamSize(room: Room, team: Team): number { return room.players.filter(p => p.team === team).length; }
function validateCards(value: unknown, count: number): string[] {
  requireRule(Array.isArray(value) && value.length === count, 'Submit exactly ' + count + ' cards.');
  requireRule(value.every(text => typeof text === 'string' && text.trim().length > 0 && text.trim().length <= 100), 'Each card must contain 1–100 characters.');
  return value.map(text => text.trim());
}

export function applyCommand(room: Room, playerId: string, command: Command, now: number, _online: Set<string>): void {
  const player = room.players.find(p => p.id === playerId);
  requireRule(player, 'You are no longer in this room.');
  requireRule(command && typeof command === 'object', 'Invalid command.');
  switch (command.type) {
    case 'settings':
      requireRule(playerId === room.hostId && room.phase === 'lobby', 'Only the host can change lobby settings.');
      room.settings = validateSettings(command.settings);
      break;
    case 'kick':
      requireRule(playerId === room.hostId && room.phase === 'lobby', 'Only the host can remove lobby players.');
      requireRule(command.playerId !== room.hostId && room.players.some(p => p.id === command.playerId), 'Cannot remove that player.');
      room.players = room.players.filter(p => p.id !== command.playerId);
      break;
    case 'start':
      requireRule(playerId === room.hostId && room.phase === 'lobby', 'Only the host can start card submissions.');
      requireRule(room.players.length >= MIN_PLAYERS, 'At least four players are required.');
      room.phase = 'submission';
      break;
    case 'submit':
      requireRule(room.phase === 'submission' && player.cards === undefined, 'Cards cannot be edited after submission.');
      player.cards = validateCards(command.cards, room.settings.cardsPerPlayer);
      if (room.players.every(p => p.cards !== undefined)) {
        assignTeams(room);
        room.deck = shuffled(room.players.flatMap(p => p.cards!.map((text, index) => ({ id: p.id + ':' + index, text }))));
        room.phase = 'teams';
      }
      break;
    case 'shuffle':
      requireRule(playerId === room.hostId && room.phase === 'teams', 'Only the host can shuffle teams.');
      assignTeams(room);
      break;
    case 'move': {
      requireRule(playerId === room.hostId && room.phase === 'teams', 'Only the host can balance teams.');
      const target = room.players.find(p => p.id === command.playerId);
      requireRule(target?.team, 'Player not found.');
      requireRule(teamSize(room, target.team) - teamSize(room, otherTeam(target.team)) === 1, 'Move a player from the larger team or swap two players.');
      target.team = otherTeam(target.team);
      break;
    }
    case 'swap': {
      requireRule(playerId === room.hostId && room.phase === 'teams', 'Only the host can swap players.');
      const first = room.players.find(p => p.id === command.first);
      const second = room.players.find(p => p.id === command.second);
      requireRule(first?.team && second?.team && first.team !== second.team, 'Select one player from each team.');
      [first.team, second.team] = [second.team, first.team];
      break;
    }
    default: throw new Error('That action is not available.');
  }
  room.expiresAt = now + ROOM_TTL;
}
export function advanceClock(_room: Room, _now: number, _online: Set<string>): boolean { return false; }
export function nextAlarm(room: Room): number { return room.expiresAt; }
export function project(room: Room, self: string, online: Set<string>, now: number): Snapshot {
  return {
    code: room.code, self, hostId: room.hostId, phase: room.phase, settings: room.settings, scores: room.scores,
    players: room.players.map(p => ({ id: p.id, name: p.name, online: online.has(p.id), submitted: p.cards !== undefined, team: p.team })),
    cardsRemaining: room.deck.length, serverNow: now,
  };
}
export { MIN_PLAYERS };
