import { makePlayer, requireRule, shuffled } from '../fishbowl/engine.ts';
import { ROOM_TTL } from '../../../shared/fishbowl.ts';
import { DIFFICULTIES, WHO_DEFAULT_SETTINGS, WHO_MAX_PLAYERS, WHO_MIN_PLAYERS, WHO_TIMERS } from '../../../shared/who-am-i.ts';
import { availableCategories, availableWords, normalizeWord } from './words.ts';
import type { WhoRoom, WhoPlayer, WhoCommand, WhoSettings, WhoSnapshot } from '../../../shared/who-am-i.ts';

function validateSettings(settings: WhoSettings, count: number): WhoSettings {
  requireRule(settings && DIFFICULTIES.includes(settings.difficulty), 'Choose a valid difficulty.');
  requireRule(WHO_TIMERS.some(t => t === settings.submissionSeconds), 'Choose a valid suggestion window.');
  requireRule(Number.isInteger(settings.losers) && settings.losers >= 1 && settings.losers < Math.max(2, count), 'Loser count must be smaller than the player count.');
  return { difficulty: settings.difficulty, submissionSeconds: settings.submissionSeconds, losers: settings.losers };
}
export function createRoom(code: string, name: unknown, now: number): WhoRoom {
  const host = makePlayer(name);
  return { code, hostId: host.id, players: [host], phase: 'lobby', settings: {...WHO_DEFAULT_SETTINGS}, expiresAt: now+ROOM_TTL,
    order: [], turnSequence: 0, round: 0, gameNumber: 0, previousWords: [], suggestions: {} };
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
function usedWords(room: WhoRoom): Set<string> {
  return new Set(room.players.flatMap(p => p.word ? [normalizeWord(p.word)] : []));
}
function available(room: WhoRoom): string[] {
  return availableCategories(room.settings.difficulty, usedWords(room));
}
function startTurn(room: WhoRoom, player: WhoPlayer) {
  room.suggestions = {};
  room.turn = {id:++room.turnSequence, playerId:player.id, stage:player.word ? 'guessing' : 'category', deadline:null};
}
function startGame(room: WhoRoom) {
  requireRule(room.players.length >= WHO_MIN_PLAYERS, 'At least two players are required.');
  room.settings = validateSettings(room.settings,room.players.length);
  for (const p of room.players) { delete p.word; delete p.category; delete p.rank; }
  room.order = shuffled(room.players.map(p => p.id));
  room.phase = 'playing';
  room.round = 1;
  room.gameNumber++;
  delete room.finishedReason;
  startTurn(room,room.players.find(p=>p.id===room.order[0])!);
}
function finish(room: WhoRoom, reason: 'completed'|'ended') {
  room.phase = 'finished'; room.finishedReason=reason;
  room.suggestions = {}; delete room.turn;
}
function advanceTurn(room: WhoRoom) {
  const old = room.turn!;
  const index = room.order.indexOf(old.playerId);
  for(let offset=1;offset<=room.order.length;offset++){
    const next=(index+offset)%room.order.length;
    const player=room.players.find(p=>p.id===room.order[next])!;
    if(player.rank===undefined){
      if(next<=index)room.round++;
      startTurn(room,player);
      return;
    }
  }
  finish(room,'completed');
}
function activeTurn(room: WhoRoom, turnId: number) {
  requireRule(room.phase === 'playing' && room.turn && room.turn.id === turnId,'That turn is no longer active.');
  return room.turn;
}
function chooseWord(room: WhoRoom) {
  const turn=room.turn!;
  const player=room.players.find(p=>p.id===turn.playerId)!;
  const used=usedWords(room);
  const unique=new Map<string,string>();
  for(const word of Object.values(room.suggestions).flat()){
    const key=normalizeWord(word);
    if(!used.has(key) && !unique.has(key))unique.set(key,word);
  }
  let pool=[...unique.values()];
  if(!pool.length)pool=availableWords(player.category!,room.settings.difficulty,used);
  requireRule(pool.length>0,'No unused words remain in this category.');
  const history=new Set(room.previousWords.map(normalizeWord));
  const fresh=pool.filter(w=>!history.has(normalizeWord(w)));
  const freshBank=availableWords(player.category!,room.settings.difficulty,used).filter(w=>!history.has(normalizeWord(w)));
  if(fresh.length)pool=fresh;
  else if(freshBank.length)pool=freshBank;
  player.word=pool[Math.floor(Math.random()*pool.length)];
  room.previousWords=[...room.previousWords.filter(w=>normalizeWord(w)!==normalizeWord(player.word!)),player.word].slice(-1000);
  room.suggestions={};
  turn.stage='guessing';
  turn.deadline=null;
}
function validSuggestions(value: unknown): string[] {
  requireRule(Array.isArray(value) && value.length<=5,'Submit up to five suggestions.');
  requireRule(value.every(w=>typeof w==='string' && w.trim().length>0 && w.trim().length<=80),'Each suggestion must contain 1–80 characters.');
  return value.map(w=>w.trim().replace(/\s+/g,' '));
}

export function applyCommand(room: WhoRoom, playerId: string, command: WhoCommand, now: number, _online: Set<string>): void {
  requireRule(room.players.some(p => p.id === playerId), 'You are no longer in this room.');
  requireRule(command && typeof command === 'object', 'Invalid command.');
  const host=playerId===room.hostId;
  switch (command.type) {
    case 'settings':
      requireRule(host && room.phase === 'lobby', 'Only the host can change lobby settings.');
      room.settings = validateSettings(command.settings, room.players.length);
      break;
    case 'kick':
      requireRule(host && room.phase === 'lobby', 'Only the host can remove lobby players.');
      requireRule(command.playerId !== room.hostId && room.players.some(p => p.id === command.playerId), 'Cannot remove that player.');
      room.players = room.players.filter(p => p.id !== command.playerId);
      room.settings.losers = Math.min(room.settings.losers, Math.max(1, room.players.length-1));
      break;
    case 'start':
      requireRule(host && room.phase === 'lobby','Only the host can start the game.');
      startGame(room); break;
    case 'category': {
      const turn=activeTurn(room,command.turnId);
      requireRule(playerId===turn.playerId && turn.stage==='category','Only the current guesser can choose a category.');
      requireRule(available(room).includes(command.category),'Choose an available category.');
      const player=room.players.find(p=>p.id===playerId)!;
      player.category=command.category;
      turn.stage='submitting';
      turn.deadline=now+room.settings.submissionSeconds*1000;
      room.suggestions={};
      break;
    }
    case 'suggest': {
      const turn=activeTurn(room,command.turnId);
      requireRule(turn.stage==='submitting' && turn.playerId!==playerId && turn.deadline!==null && now<turn.deadline,'You cannot submit suggestions for this turn.');
      requireRule(!Object.hasOwn(room.suggestions,playerId),'You already submitted your suggestions.');
      room.suggestions[playerId]=validSuggestions(command.words);
      if(Object.keys(room.suggestions).length===room.players.length-1)chooseWord(room);
      break;
    }
    case 'next':
    case 'correct': {
      const turn=activeTurn(room,command.turnId);
      requireRule(turn.playerId===playerId || host,'Only the current guesser or host can control this turn.');
      requireRule(turn.stage==='guessing','Wait until a secret word is assigned.');
      if(command.type==='correct'){
        const player=room.players.find(p=>p.id===turn.playerId)!;
        player.rank=room.players.filter(p=>p.rank!==undefined).length+1;
        if(room.players.filter(p=>p.rank===undefined).length<=room.settings.losers){finish(room,'completed');break;}
      }
      advanceTurn(room);
      break;
    }
    case 'skip': {
      const turn=activeTurn(room,command.turnId);
      requireRule(host,'Only the host can skip a turn.');
      if(turn.stage==='submitting')chooseWord(room);
      advanceTurn(room);
      break;
    }
    case 'end':
      requireRule(host && room.phase==='playing' && command.gameNumber===room.gameNumber,'Only the host can end this game.');
      finish(room,'ended'); break;
    case 'replay':
      requireRule(host && room.phase==='finished' && command.gameNumber===room.gameNumber,'Only the host can replay this finished game.');
      startGame(room); break;
    default: throw new Error('That action is not available.');
  }
  room.expiresAt = now+ROOM_TTL;
}
export function advanceClock(room: WhoRoom, now: number, _online: Set<string>): boolean {
  if(room.phase==='playing' && room.turn?.stage==='submitting' && room.turn.deadline!==null && now>=room.turn.deadline){
    chooseWord(room);
    room.expiresAt=now+ROOM_TTL;
    return true;
  }
  return false;
}
export function nextAlarm(room: WhoRoom): number { return Math.min(room.expiresAt,room.turn?.deadline??Infinity); }
export function project(room: WhoRoom, self: string, online: Set<string>, now: number): WhoSnapshot {
  return { code: room.code, self, hostId: room.hostId, phase: room.phase, settings: room.settings,
    players: room.players.map(p => ({id:p.id, name:p.name, online:online.has(p.id), category:p.category, rank:p.rank, ...(p.id !== self || room.phase === 'finished' || p.rank ? {word:p.word} : {})})),
    turn: room.turn, submission:room.turn?.stage==='submitting'?{submitted:Object.keys(room.suggestions).length,total:room.players.length-1,selfSubmitted:Object.hasOwn(room.suggestions,self)}:undefined,
    round: room.round, availableCategories: room.turn?.stage==='category' && room.turn.playerId===self?available(room):[], gameNumber: room.gameNumber, finishedReason: room.finishedReason, serverNow:now };
}
