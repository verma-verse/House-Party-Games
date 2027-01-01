import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ROOM_CODE } from '../../../shared/fishbowl';
import type { MrWhiteCommand, MrWhiteSnapshot, MrWhiteSettings } from '../../../shared/mr-white';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import type { Confirmation } from '../../components/ConfirmDialog';
import { PageShell } from '../../components/PageShell';
import { useGameNavigationGuard } from '../../hooks/useGameNavigationGuard';
import { categoriesFor } from './words';
import { DIFFICULTIES } from './types';
import type { Difficulty } from './types';
import { enterRoom, savedName, savedToken, useRoom } from './room-client';

const primary = 'rounded-xl bg-primary px-5 py-3 font-bold text-on-primary hover:bg-primary-hover disabled:opacity-40';
const secondary = 'rounded-xl border border-line bg-surface px-4 py-3 font-bold hover:bg-paper disabled:opacity-40';
const panel = 'rounded-3xl border border-game-line bg-surface game-panel p-5 sm:p-7';
const input = 'w-full rounded-xl border border-line bg-paper px-4 py-3 focus:border-selection-line';
const roomPath = (code: string) => '/mr-white/room/' + code;
type Action = MrWhiteCommand extends infer C ? C extends {step:number} ? Omit<C,'step'> : never : never;
type Controls = { state: MrWhiteSnapshot; send: (action: Action) => void; disabled: boolean; confirm: (c: Confirmation) => void };

export function MrWhiteRoomEntry({ roomCode }: { roomCode?: string }) {
  const [name,setName] = useState(savedName);
  const [code,setCode] = useState(roomCode || '');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const navigate = useNavigate();
  async function enter(join: boolean) {
    setBusy(true); setError('');
    try {
      const target = code.trim().toUpperCase();
      if (join && !ROOM_CODE.test(target)) throw new Error('Enter a valid six-character room code.');
      if (join && savedToken(target)) {
        void navigate(roomPath(target), {state:{resume:true}}); return;
      }
      const credentials = await enterRoom(name,join ? target : undefined);
      void navigate(roomPath(credentials.code), {state:{token:credentials.token},replace:Boolean(roomCode)});
    } catch(e) { setError(e instanceof Error ? e.message : 'Unable to connect.'); }
    finally {setBusy(false);}
  }
  return <div className="mx-auto max-w-xl">
    {roomCode && <h1 className="mb-5 text-4xl font-extrabold tracking-tight">Join Mr. White</h1>}
    <p className="mb-5 text-sm text-muted">Everyone uses their own phone. Give clues and discuss together in person.</p>
    <section className={panel+' space-y-4'}>
      {roomCode && <h2 className="text-xl font-extrabold">Room {roomCode}</h2>}
      <label className="block font-bold">Your name<input className={input+' mt-2'} value={name} onChange={e=>setName(e.target.value)} placeholder="Name" maxLength={32}/></label>
      {!roomCode && <>
        <button className={primary+' w-full'} disabled={busy || !name.trim()} onClick={()=>void enter(false)}>Create room</button>
        <label className="block border-t border-line pt-4 font-bold">Room code<input className={input+' mt-2 uppercase tracking-widest'} value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="ABC234" maxLength={6}/></label>
      </>}
      <button className={secondary+' w-full'} disabled={busy || !ROOM_CODE.test(code) || (!name.trim()&&!savedToken(code))} onClick={()=>void enter(true)}>{busy?'Connecting…':savedToken(code)?'Reconnect':'Join room'}</button>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </section>
    <p className="mt-4 text-sm text-muted">3–30 players · The host plays too.</p>
  </div>;
}

function Lobby({state,send,disabled,confirm}:Controls) {
  const host = state.self===state.hostId;
  const [copied,setCopied]=useState(false);
  const [copyError,setCopyError]=useState(false);
  const n=state.players.length;
  const s=state.settings;
  const opponents=s.undercoverCount+s.whiteCount;
  const issue=n<3?'At least 3 players are required.':opponents===0?'Choose at least one impostor.':opponents>=n-opponents?'Undercover + Mr. White must be fewer than Civilians.':'';
  const change=(patch:Partial<MrWhiteSettings>)=>send({type:'settings',settings:{...s,...patch}});
  const invite=window.location.origin+roomPath(state.code);
  return <div className="grid gap-4 md:grid-cols-2">
    <section className={panel}>
      <div className="flex items-center justify-between"><h2 className="text-xl font-extrabold">Room code</h2><span className="text-sm text-muted">{n}/30 players</span></div>
      <p className="my-4 text-5xl font-extrabold tracking-widest">{state.code}</p>
      <button className={secondary+' w-full'} onClick={async()=>{try{await navigator.clipboard.writeText(invite);setCopied(true);}catch{setCopyError(true);}}}>{copied?'Link copied!':'Copy invite link'}</button>
      {copyError&&<input readOnly className={input+' mt-3'} value={invite} onFocus={e=>e.target.select()}/>}
      <ul className="mt-4 divide-y divide-line">{state.players.map(p=><li key={p.id} className="flex items-center justify-between gap-3 py-3"><div><p className="break-words font-bold">{p.name}{p.id===state.self?' (you)':''}{p.id===state.hostId?' · Host':''}</p><p className="text-xs text-muted">{p.online?'Connected':'Offline'}</p></div>{host&&p.id!==state.self&&<button className="text-sm font-bold text-danger" disabled={disabled} onClick={()=>confirm({title:'Remove player?',description:'Remove '+p.name+' from the lobby?',confirmLabel:'Remove',onConfirm:()=>send({type:'kick',targetId:p.id})})}>Remove</button>}</li>)}</ul>
    </section>
    <section className={panel+' space-y-5'}>
      <h2 className="text-xl font-extrabold">Game settings</h2>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-success-soft p-3"><p className="text-xs font-semibold">Civilians</p><p className="mt-2 text-2xl font-extrabold">{Math.max(0,n-opponents)}</p></div>
        {(['undercoverCount','whiteCount'] as const).map(key=><label className="rounded-xl bg-paper p-3 text-xs font-semibold" key={key}>{key==='undercoverCount'?'Undercover':'Mr. White'}<select aria-label={key==='undercoverCount'?'Undercover count':'Mr. White count'} className="mt-2 w-full rounded-lg border border-line bg-surface p-2 text-lg font-bold" disabled={!host||disabled} value={s[key]} onChange={e=>change({[key]:Number(e.target.value)})}>{Array.from({length:n+1},(_,i)=><option key={i} value={i}>{i}</option>)}</select></label>)}
      </div>
      <label className="block font-bold">Difficulty<select className={input+' mt-2 capitalize'} value={s.difficulty} disabled={!host||disabled} onChange={e=>change({difficulty:e.target.value as Difficulty,category:'all'})}>{DIFFICULTIES.map(d=><option key={d} value={d}>{d}</option>)}</select></label>
      <label className="block font-bold">Category<select className={input+' mt-2'} value={s.category} disabled={!host||disabled} onChange={e=>change({category:e.target.value})}><option value="all">Mixed categories</option>{categoriesFor(s.difficulty).map(c=><option key={c}>{c}</option>)}</select></label>
      {issue&&<p className="text-sm font-semibold text-danger">{issue}</p>}
      {host?<button disabled={disabled||!!issue} className={primary+' w-full'} onClick={()=>confirm({title:'Start Mr. White?',description:'Roles and words will be assigned privately. New players cannot join.',confirmLabel:'Start game',onConfirm:()=>send({type:'start'})})}>Start game</button>:<p className="text-sm text-muted">Waiting for the host.</p>}
    </section>
  </div>;
}

function SecretWord({word}:{word:string|null}) {
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    if(!visible)return;
    const hide=()=>setVisible(false);
    const timer=window.setTimeout(hide,8000);
    window.addEventListener('blur',hide);
    document.addEventListener('visibilitychange',hide);
    return ()=>{window.clearTimeout(timer);window.removeEventListener('blur',hide);document.removeEventListener('visibilitychange',hide);};
  },[visible]);
  return <section className="rounded-3xl bg-feature p-5 text-center text-on-feature">
    <p className="text-sm font-semibold text-feature-muted">Your private word</p>
    {visible?<><p className="my-4 break-words text-4xl font-extrabold">{word??'Mr. White'}</p>{word===null&&<p className="mb-3 text-sm text-feature-muted">You have no word. Listen carefully and blend in.</p>}</>:<p className="my-4 text-3xl font-extrabold tracking-widest">•••••</p>}
    <button type="button" className="w-full rounded-xl bg-feature-action px-4 py-3 font-bold text-on-feature-action hover:bg-feature-action-hover" onClick={()=>setVisible(v=>!v)}>{visible?'Hide my word':'Reveal my word'}</button>
    {visible&&<p className="mt-2 text-xs text-feature-muted">Hides automatically after a few seconds.</p>}
  </section>;
}

function PlayerList({state}:{state:MrWhiteSnapshot}) {
  return <section className={panel}><h2 className="mb-3 font-extrabold">Players</h2><ul className="divide-y divide-line">{state.players.map(p=><li key={p.id} className="flex items-center justify-between gap-3 py-2"><span className={'break-words font-semibold '+(p.eliminated?'line-through text-muted':'')}>{p.name}{p.id===state.self?' (you)':''}</span><span className="shrink-0 text-xs text-muted">{p.eliminated?'Eliminated':p.id===state.speakerId?'Speaking':state.phase==='ready'&&p.ready?'Ready':p.online?'Connected':'Offline'}</span></li>)}</ul></section>;
}
function Play({state,send,disabled,confirm}:Controls) {
  const host=state.self===state.hostId;
  const alive=state.players.filter(p=>!p.eliminated);
  const me=state.players.find(p=>p.id===state.self);
  const actor=state.players.find(p=>p.id===state.speakerId);
  const guesser=state.players.find(p=>p.id===state.guesserId);
  const ready=state.players.filter(p=>p.ready).length;
  const readyPhase=state.phase==='ready';
  const vote=state.voting;
  const name=(id:string)=>state.players.find(p=>p.id===id)?.name??'Player';
  return <div className="mx-auto max-w-2xl space-y-4">
    <section className="rounded-3xl border border-game-line bg-game game-panel p-5 text-center sm:p-7">
      {readyPhase?<>
        <h2 className="text-3xl font-extrabold">Memorize your word</h2>
        <p className="mt-2 text-sm text-muted">{ready}/{state.players.length} ready. Reveal your word below, then tap Ready.</p>
        <button disabled={disabled||me?.ready} className={primary+' mt-5 w-full'} onClick={()=>send({type:'ready'})}>{me?.ready?'Ready · waiting for everyone':'Ready'}</button>
        {host&&ready<state.players.length&&<button disabled={disabled} className={secondary+' mt-3 w-full'} onClick={()=>confirm({title:'Start the round now?',description:'Players who have not marked ready can still reveal their words later.',confirmLabel:'Start round',onConfirm:()=>send({type:'start-round'})})}>Start round anyway</button>}
      </>:state.phase==='speaking'?<>
        <p className="text-sm font-bold text-muted">Round {state.round} · Speaker {state.speakerNumber}/{state.speakerTotal}</p>
        <h2 className="my-5 break-words text-4xl font-extrabold">{actor?.id===state.self?'Your turn to speak':actor?.name}</h2>
        <p className="text-sm text-muted">{actor?.online?'Say one word without revealing your secret word.':'Waiting for the speaker to reconnect.'}</p>
        {(host||actor?.id===state.self)&&<button disabled={disabled} className={primary+' mt-5 w-full'} onClick={()=>send({type:'next'})}>{state.speakerNumber===state.speakerTotal?'Start discussion':'Next speaker'}</button>}
        {host&&<button disabled={disabled} className={secondary+' mt-3 w-full'} onClick={()=>confirm({title:'Skip this speaker?',description:'They stay in the game and may speak in the next round.',confirmLabel:'Skip turn',onConfirm:()=>send({type:'skip'})})}>Skip turn</button>}
      </>:state.phase==='discussion'?<>
        <p className="text-sm font-bold text-muted">Round {state.round}</p>
        <h2 className="my-3 text-3xl font-extrabold">Discussion</h2>
        <p className="text-sm text-muted">Discuss clues, vote together or use secret digital voting.</p>
        {state.voteResult&&<div className="mt-4 rounded-xl bg-paper p-4 text-left"><p className="font-extrabold">{state.voteResult.tied?'Tie — nobody is eliminated':name(state.voteResult.eliminatedId!)+' was eliminated'}</p>{Object.entries(state.voteResult.counts).sort((a,b)=>b[1]-a[1]).map(([id,count])=><p className="mt-1 text-sm" key={id}>{name(id)}: {count} {count===1?'vote':'votes'}</p>)}</div>}
        {host?<div className="mt-5 space-y-3">
          <button className={primary+' w-full'} disabled={disabled} onClick={()=>send({type:'open-vote'})}>Start digital vote</button>
          <div className="rounded-xl border border-line p-4 text-left"><h3 className="font-bold">Physical vote</h3><p className="mb-3 text-xs text-muted">If the group votes in person, record the elimination here.</p>{alive.map(p=><div key={p.id} className="flex items-center justify-between gap-2 border-t border-line py-2"><span className="break-words font-semibold">{p.name}</span><button className="shrink-0 rounded-lg bg-danger-soft px-3 py-2 text-sm font-bold text-danger" disabled={disabled} onClick={()=>confirm({title:'Eliminate '+p.name+'?',description:'Confirm the outcome of the group’s physical vote.',confirmLabel:'Eliminate',onConfirm:()=>send({type:'eliminate',targetId:p.id})})}>Eliminate</button></div>)}</div>
          <button className={secondary+' w-full'} disabled={disabled} onClick={()=>send({type:'next-round'})}>Start round {state.round+1}</button>
        </div>:<p className="mt-4 text-sm text-muted">Waiting for the host to start voting or the next round.</p>}
      </>:state.phase==='voting'&&vote?<>
        <h2 className="text-3xl font-extrabold">Secret vote</h2>
        <p className="mt-2 text-sm text-muted">{vote.cast}/{vote.total} votes cast. The most votes eliminates a player; a tie eliminates nobody.</p>
        {me?.eliminated?<p className="mt-5 font-bold">Eliminated players cannot vote.</p>:vote.selfVoted?<p className="mt-5 font-bold">Vote submitted. Waiting for others…</p>:<div className="mt-4 space-y-2">{alive.filter(p=>p.id!==state.self).map(p=><button key={p.id} disabled={disabled} className={secondary+' w-full'} onClick={()=>confirm({title:'Vote for '+p.name+'?',description:'Your vote is private and cannot be changed.',confirmLabel:'Vote',onConfirm:()=>send({type:'vote',targetId:p.id})})}>{p.name}</button>)}</div>}
        {host&&<button className={secondary+' mt-4 w-full'} disabled={disabled} onClick={()=>confirm({title:'Cancel this vote?',description:'Discard the ballots and return to discussion without eliminating anyone.',confirmLabel:'Cancel vote',onConfirm:()=>send({type:'cancel-vote'})})}>Cancel vote</button>}
      </>:<>
        <p className="text-sm font-semibold text-muted">Mr. White eliminated</p>
        <h2 className="my-4 break-words text-4xl font-extrabold">{guesser?.name}</h2>
        <p className="text-sm text-muted">One chance to guess the Civilians’ word aloud. The group decides if it is correct.</p>
        {host&&<div className="mt-5 space-y-3">{([true,false] as const).map(correct=><button key={String(correct)} disabled={disabled} className={(correct?primary:secondary)+' w-full'} onClick={()=>confirm({title:correct?'Correct guess?':'Incorrect guess?',description:'Record the group’s decision.',confirmLabel:'Confirm',onConfirm:()=>send({type:'judge',correct})})}>{correct?'Correct guess — Mr. White wins':'Incorrect guess'}</button>)}</div>}
      </>}
    </section>
    {state.myWord!==undefined&&<SecretWord key={state.step} word={state.myWord}/>}
    <PlayerList state={state}/>
  </div>;
}

function Results({state,send,disabled,confirm}:Controls) {
  const labels={civilians:'Civilians win!',undercover:'Undercover wins!',white:'Mr. White wins!',opposition:'Opposition wins!',none:'Game ended early'};
  const roleLabels={civilian:'Civilian',undercover:'Undercover',white:'Mr. White'};
  return <div className="mx-auto max-w-xl space-y-4">
    <section className="rounded-3xl border border-game-line bg-game game-panel p-6 text-center"><p className="text-sm font-bold">Game over</p><h2 className="my-4 text-4xl font-extrabold">{labels[state.result?.side??'none']}</h2>{state.result?.reason==='correct-guess'&&<p>Mr. White correctly guessed the Civilian word.</p>}{state.result?.side==='none'&&<p>No winner was declared.</p>}</section>
    <section className={panel}><h2 className="mb-3 text-xl font-extrabold">Role reveal</h2><ul className="divide-y divide-line">{state.revealed?.map(p=><li key={p.id} className="flex justify-between gap-3 py-3"><div><p className="break-words font-bold">{p.name}</p><p className="text-sm text-muted">{p.word??'No word'}{p.eliminated?' · Eliminated':''}</p></div><span className="shrink-0 text-xs font-bold">{roleLabels[p.role]}</span></li>)}</ul></section>
    {state.self===state.hostId?<button className={primary+' w-full'} disabled={disabled} onClick={()=>confirm({title:'Play again?',description:'Keep everyone in the same room with fresh roles and words.',confirmLabel:'Play again',onConfirm:()=>send({type:'replay'})})}>Play again</button>:<p className="text-center text-sm text-muted">Waiting for the host to play again.</p>}
  </div>;
}

export function MrWhiteRoomPage() {
  const {code:rawCode=''}=useParams();
  const code=rawCode.toUpperCase();
  const location=useLocation();
  const navigate=useNavigate();
  const token=(location.state as {token?:string}|null)?.token||savedToken(code);
  const {state,status,error,send,pending}=useRoom(code,token);
  const [confirmation,setConfirmation]=useState<Confirmation|null>(null);
  const [leavingTo,setLeavingTo]=useState<string|null>(null);
  useGameNavigationGuard({
    isGameActive:()=>!leavingTo&&!!state&&state.phase!=='finished',
    isPlayRoute:path=>path.toUpperCase().replace(/\/$/,'')===roomPath(code).toUpperCase(),
    isDialogOpen:()=>!!confirmation,
    onDismissDialog:()=>setConfirmation(null),
    onConfirmExit:destination=>setConfirmation({title:'Leave this room?',description:'The room stays open. Reopen the invite link on this device to reconnect.',confirmLabel:'Leave',onConfirm:()=>setLeavingTo(destination==='/'?'/':'/mr-white?mode=online')}),
  });
  useEffect(()=>{if(leavingTo)void navigate(leavingTo,{replace:true});},[leavingTo,navigate]);
  if(leavingTo)return null;
  if(!ROOM_CODE.test(code))return <PageShell deviceLabel="Multiplayer"><p>Invalid room code.</p><Link to="/mr-white?mode=online" className="underline">Back to Mr. White</Link></PageShell>;
  if(!token||status==='invalid')return <PageShell deviceLabel="Multiplayer">{error&&<p role="alert" className="mb-4 text-center text-danger">{error}</p>}<MrWhiteRoomEntry key={code} roomCode={code}/></PageShell>;
  const disabled=status!=='connected'||pending;
  const action=(a:Action)=>{if(state)send({...a,step:state.step} as MrWhiteCommand);};
  const endable=state&&state.self===state.hostId&&state.phase!=='lobby'&&state.phase!=='finished';
  return <PageShell deviceLabel="Multiplayer" onEndGame={endable?()=>setConfirmation({title:'End Mr. White?',description:'End the game and reveal all roles and words. No winner will be declared.',confirmLabel:'End game',onConfirm:()=>action({type:'end'})}):undefined}>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-2"><div><p className="text-sm font-bold text-muted">Mr. White · {code}</p><h1 className="mt-1 text-4xl font-extrabold">{state?.phase==='lobby'?'Lobby':state?.phase==='finished'?'Results':'Playing'}</h1></div><p role="status" className="text-sm font-semibold text-muted">{status==='connected'?'Connected':status==='replaced'?'Connected in another tab':'Reconnecting…'}</p></div>
    {error&&<p role="alert" className="mb-4 rounded-xl bg-danger-soft p-3 text-danger">{error}</p>}
    {!state?<section className={panel}>Connecting to room… <Link className="block underline" to="/mr-white?mode=online">Back to setup</Link></section>:state.phase==='lobby'?<Lobby state={state} send={action} confirm={setConfirmation} disabled={disabled}/>:state.phase==='finished'?<Results state={state} send={action} confirm={setConfirmation} disabled={disabled}/>:<Play state={state} send={action} confirm={setConfirmation} disabled={disabled}/>}
    {confirmation&&<ConfirmDialog confirmation={confirmation} onDismiss={()=>setConfirmation(null)}/>}
  </PageShell>;
}
