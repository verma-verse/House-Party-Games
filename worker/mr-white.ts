import { ROOM_TTL } from '../shared/fishbowl.ts';
import { ROOM_DEFAULT_SETTINGS } from '../shared/mr-white.ts';
import type { MrWhiteCommand, MrWhiteRoom, MrWhiteSettings, MrWhiteSnapshot } from '../shared/mr-white.ts';
import { makePlayer, requireRule } from './engine.ts';
import { beginRound, choosePair, createGame, eliminate, endGame, judgeGuess, nextRound, nextSpeaker, validateSetup, wordFor, MIN_PLAYERS, MAX_PLAYERS } from '../src/games/mr-white/engine.ts';
import { DIFFICULTIES } from '../src/games/mr-white/types.ts';
import { availablePairs } from '../src/games/mr-white/words.ts';
import type { GameSession } from '../src/games/mr-white/types.ts';

export function createRoom(code: string, name: unknown, now: number): MrWhiteRoom {
  const host = makePlayer(name);
  return { code, hostId: host.id, players: [host], expiresAt: now + ROOM_TTL, phase: 'lobby',
    settings: {...ROOM_DEFAULT_SETTINGS}, game: null, step: 1, ready: [], ballots: {}, history: [], spokenCount: 0 };
}
export function joinRoom(room: MrWhiteRoom, name: unknown, now: number) {
  requireRule(room.phase === 'lobby', 'The game has already started. Only existing players can reconnect.');
  requireRule(room.players.length < MAX_PLAYERS, 'This room is full.');
  const player = makePlayer(name);
  requireRule(!room.players.some(p => p.name.toLowerCase() === player.name.toLowerCase()), 'That name is already in use.');
  room.players.push(player);
  room.expiresAt = now + ROOM_TTL;
  return player;
}
function settings(value: MrWhiteSettings): MrWhiteSettings {
  requireRule(value && Number.isInteger(value.undercoverCount) && Number.isInteger(value.whiteCount) &&
    value.undercoverCount >= 0 && value.whiteCount >= 0 && value.undercoverCount + value.whiteCount < MAX_PLAYERS,
    'Choose valid role counts.');
  requireRule(DIFFICULTIES.includes(value.difficulty) && typeof value.category === 'string' &&
    availablePairs(value.difficulty, value.category).length > 0, 'Choose a valid difficulty and category.');
  return {undercoverCount:value.undercoverCount, whiteCount:value.whiteCount, difficulty:value.difficulty, category:value.category};
}
function start(room: MrWhiteRoom) {
  const setup = {...room.settings, names: room.players.map(p => p.name)};
  const issue = validateSetup(setup);
  requireRule(!issue, issue || 'Invalid setup.');
  const {pair, seenPairIds} = choosePair(setup, room.history);
  const game = createGame(setup, pair);
  // Room identities remain stable through replay and reconnect.
  game.players.forEach((p, i) => { p.id = room.players[i].id; });
  room.game = game;
  room.history = seenPairIds;
  room.ready = [];
  room.ballots = {};
  room.voteResult = undefined;
  room.spokenCount = 0;
  room.phase = 'ready';
  room.step++;
}
function transition(room: MrWhiteRoom, game: GameSession) {
  room.game = game;
  requireRule(game.phase !== 'handoff' && game.phase !== 'revealed', 'Invalid room phase.');
  room.phase = game.phase;
  room.step++;
}
function startRound(room: MrWhiteRoom) {
  room.spokenCount = 0;
  room.voteResult = undefined;
  transition(room, beginRound(room.game!, Math.random));
}
function advanceSpeaker(room: MrWhiteRoom, skipped: boolean) {
  const game = room.game!;
  if (!skipped) room.spokenCount++;
  let next = nextSpeaker(game);
  // If the first speaker is skipped, ensure a word-holder still opens the round.
  if (next.phase === 'speaking' && room.spokenCount === 0) {
    const first = next.speakingOrder.findIndex((id, i) => i >= next.speakerIndex && next.players.find(p => p.id === id)?.role !== 'white');
    if (first < 0) next = {...next, phase: 'discussion'};
    else if (first !== next.speakerIndex) {
      const order = [...next.speakingOrder];
      [order[next.speakerIndex], order[first]] = [order[first], order[next.speakerIndex]];
      next = {...next, speakingOrder: order};
    }
  }
  transition(room, next);
}
const living = (room: MrWhiteRoom) => room.game?.players.filter(p => !p.eliminated) ?? [];
function chooseElimination(room: MrWhiteRoom, id: string) {
  requireRule(living(room).some(p => p.id === id), 'Choose a player still in the game.');
  transition(room, eliminate(room.game!, id));
}
function resolveVote(room: MrWhiteRoom) {
  const counts: Record<string, number> = {};
  for (const id of Object.values(room.ballots)) counts[id] = (counts[id] || 0) + 1;
  const high = Math.max(0, ...Object.values(counts));
  const top = Object.keys(counts).filter(id => counts[id] === high);
  room.voteResult = {tied: top.length !== 1, counts, ...(top.length === 1 ? {eliminatedId: top[0]} : {})};
  room.ballots = {};
  room.phase = 'discussion';
  if (top.length === 1) chooseElimination(room, top[0]);
  else room.step++;
}
export function applyCommand(room: MrWhiteRoom, playerId: string, command: MrWhiteCommand, now: number, _online: Set<string>) {
  requireRule(room.players.some(p => p.id === playerId), 'You are no longer in this room.');
  requireRule(command && command.step === room.step, 'That action is no longer current.');
  const host = playerId === room.hostId;
  const game = room.game;
  switch (command.type) {
    case 'settings':
      requireRule(host && room.phase === 'lobby', 'Only the host can change lobby settings.');
      requireRule(command.settings && command.settings.undercoverCount <= room.players.length && command.settings.whiteCount <= room.players.length, 'Role counts cannot exceed the player count.');
      room.settings = settings(command.settings); break;
    case 'kick':
      requireRule(host && room.phase === 'lobby' && command.targetId !== room.hostId && room.players.some(p => p.id === command.targetId), 'Only the host can remove another lobby player.');
      room.players = room.players.filter(p => p.id !== command.targetId);
      room.settings.undercoverCount = Math.min(room.settings.undercoverCount, room.players.length);
      room.settings.whiteCount = Math.min(room.settings.whiteCount, room.players.length);
      break;
    case 'start':
      requireRule(host && room.phase === 'lobby' && room.players.length >= MIN_PLAYERS, 'Only the host can start with at least three players.');
      start(room); break;
    case 'ready':
      requireRule(room.phase === 'ready', 'The reveal stage is over.');
      if (!room.ready.includes(playerId)) room.ready.push(playerId);
      if (room.ready.length === room.players.length) startRound(room);
      break;
    case 'start-round':
      requireRule(host && room.phase === 'ready', 'Only the host can advance the reveal stage.');
      startRound(room); break;
    case 'next':
    case 'skip':
      requireRule(room.phase === 'speaking' && game && (host || (command.type === 'next' && game.speakingOrder[game.speakerIndex] === playerId)), 'Only the current speaker or host can advance; only the host can skip.');
      advanceSpeaker(room, command.type === 'skip'); break;
    case 'eliminate':
      requireRule(host && room.phase === 'discussion', 'Only the host can record a physical vote during discussion.');
      room.voteResult = undefined;
      chooseElimination(room, command.targetId); break;
    case 'open-vote':
      requireRule(host && room.phase === 'discussion', 'Only the host can open voting during discussion.');
      room.ballots = {}; room.voteResult = undefined; room.phase = 'voting'; room.step++; break;
    case 'vote':
      requireRule(room.phase === 'voting' && living(room).some(p => p.id === playerId), 'Only living players can vote.');
      requireRule(command.targetId !== playerId && living(room).some(p => p.id === command.targetId), 'Vote for another living player.');
      requireRule(!Object.hasOwn(room.ballots, playerId), 'You have already voted.');
      room.ballots[playerId] = command.targetId;
      if (Object.keys(room.ballots).length === living(room).length) resolveVote(room);
      break;
    case 'cancel-vote':
      requireRule(host && room.phase === 'voting', 'Only the host can cancel the vote.');
      room.ballots = {}; room.phase = 'discussion'; room.step++; break;
    case 'next-round':
      requireRule(host && room.phase === 'discussion' && game, 'Only the host can begin the next round.');
      room.spokenCount = 0; room.voteResult = undefined;
      transition(room, nextRound(game, Math.random)); break;
    case 'judge':
      requireRule(host && room.phase === 'guess' && game && typeof command.correct === 'boolean', 'Only the host can record the group’s decision.');
      transition(room, judgeGuess(game, command.correct)); break;
    case 'end':
      requireRule(host && game && room.phase !== 'lobby' && room.phase !== 'finished', 'Only the host can end an active game.');
      room.ballots = {}; transition(room, endGame(game)); break;
    case 'replay':
      requireRule(host && room.phase === 'finished', 'Only the host can replay a finished game.');
      start(room); break;
    default: throw new Error('That action is not available.');
  }
  room.expiresAt = now + ROOM_TTL;
}
export function advanceClock(): boolean { return false; }
export function nextAlarm(room: MrWhiteRoom): number { return room.expiresAt; }
export function project(room: MrWhiteRoom, self: string, online: Set<string>, now: number): MrWhiteSnapshot {
  const game = room.game;
  const me = game?.players.find(p => p.id === self);
  const finished = room.phase === 'finished';
  return {
    code: room.code, self, hostId: room.hostId, phase: room.phase, settings: room.settings, serverNow: now, step: room.step,
    round: game?.round ?? 0,
    players: room.players.map(p => ({id:p.id, name:p.name, online:online.has(p.id),
      eliminated:game?.players.find(g => g.id === p.id)?.eliminated ?? false, ready:room.ready.includes(p.id)})),
    ...(game && me && !finished ? {myWord:wordFor(game, me)} : {}),
    ...(room.phase === 'speaking' && game ? {speakerId:game.speakingOrder[game.speakerIndex],speakerNumber:game.speakerIndex+1,speakerTotal:game.speakingOrder.length} : {}),
    ...(room.phase === 'guess' && game?.guesserId ? {guesserId:game.guesserId} : {}),
    ...(room.phase === 'voting' ? {voting:{cast:Object.keys(room.ballots).length, total:living(room).length, selfVoted:Object.hasOwn(room.ballots, self)}} : {}),
    ...(room.voteResult ? {voteResult:room.voteResult} : {}),
    ...(finished && game?.result ? {result:game.result, revealed:game.players.map(p => ({...p, word:wordFor(game,p)}))} : {}),
  };
}
