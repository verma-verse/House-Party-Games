import { makePlayer, requireRule } from './engine.ts';
import { ROOM_TTL } from '../shared/fishbowl.ts';
import { DIFFICULTIES, WHO_DEFAULT_SETTINGS, WHO_MAX_PLAYERS, WHO_TIMERS } from '../shared/who-am-i.ts';
import type { WhoRoom, WhoPlayer, WhoCommand, WhoSettings, WhoSnapshot } from '../shared/who-am-i.ts';

function validateSettings(settings: WhoSettings, count: number): WhoSettings {
  requireRule(settings && DIFFICULTIES.includes(settings.difficulty), 'Choose a valid difficulty.');
  requireRule(WHO_TIMERS.some(t => t === settings.turnSeconds), 'Choose a valid timer.');
  requireRule(Number.isInteger(settings.losers) && settings.losers >= 1 && settings.losers < Math.max(2, count), 'Loser count must be smaller than the player count.');
  return { difficulty: settings.difficulty, turnSeconds: settings.turnSeconds, losers: settings.losers };
}
export function createRoom(code: string, name: unknown, now: number): WhoRoom {
  const host = makePlayer(name);
  return { code, hostId: host.id, players: [host], phase: 'lobby', settings: {...WHO_DEFAULT_SETTINGS}, expiresAt: now+ROOM_TTL,
    order: [], turnSequence: 0, round: 0, gameNumber: 0, previousWords: [] };
}
export function joinRoom(room: WhoRoom, name: unknown, now: number): WhoPlayer {
  requireRule(room.phase === 'lobby', 'The game has already started. Only existing players can reconnect.');
  requireRule(room.players.length < WHO_MAX_PLAYERS, 'This room is full.');
  const player = makePlayer(name);
  requireRule(!room.players.some(p => p.name.toLowerCase() === player.name.toLowerCase()), 'That name is already in use.');
  room.players.push(player);
  room.expiresAt = now + ROOM_TTL;
  return player;
}
export function applyCommand(room: WhoRoom, playerId: string, command: WhoCommand, now: number, _online: Set<string>): void {
  requireRule(room.players.some(p => p.id === playerId), 'You are no longer in this room.');
  requireRule(command && typeof command === 'object', 'Invalid command.');
  switch (command.type) {
    case 'settings':
      requireRule(playerId === room.hostId && room.phase === 'lobby', 'Only the host can change lobby settings.');
      room.settings = validateSettings(command.settings, room.players.length);
      break;
    case 'kick':
      requireRule(playerId === room.hostId && room.phase === 'lobby', 'Only the host can remove lobby players.');
      requireRule(command.playerId !== room.hostId && room.players.some(p => p.id === command.playerId), 'Cannot remove that player.');
      room.players = room.players.filter(p => p.id !== command.playerId);
      room.settings.losers = Math.min(room.settings.losers, Math.max(1, room.players.length-1));
      break;
    default: throw new Error('That action is not available.');
  }
  room.expiresAt = now+ROOM_TTL;
}
export function advanceClock(_room: WhoRoom, _now: number, _online: Set<string>): boolean { return false; }
export function nextAlarm(room: WhoRoom): number { return room.expiresAt; }
export function project(room: WhoRoom, self: string, online: Set<string>, now: number): WhoSnapshot {
  return { code: room.code, self, hostId: room.hostId, phase: room.phase, settings: room.settings,
    players: room.players.map(p => ({id:p.id, name:p.name, online:online.has(p.id), category:p.category, rank:p.rank, ...(p.id !== self || room.phase === 'finished' || p.rank ? {word:p.word} : {})})),
    turn: room.turn, round: room.round, availableCategories: [], gameNumber: room.gameNumber, finishedReason: room.finishedReason, serverNow:now };
}
