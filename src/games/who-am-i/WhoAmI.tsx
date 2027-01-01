import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { PageShell } from '../../components/PageShell';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import type { Confirmation } from '../../components/ConfirmDialog';
import { useGameNavigationGuard } from '../../hooks/useGameNavigationGuard';
import { ROOM_CODE } from '../../../shared/fishbowl';
import { DIFFICULTIES, WHO_DEFAULT_SETTINGS, WHO_MAX_PLAYERS, WHO_MIN_PLAYERS, WHO_TIMERS } from '../../../shared/who-am-i';
import type { WhoCommand as Command, WhoSnapshot as Snapshot, Difficulty } from '../../../shared/who-am-i';
import { enterRoom, savedName, savedToken, useRoom } from './client';

const primary = 'rounded-xl bg-primary px-5 py-3 font-bold text-on-primary hover:bg-primary-hover disabled:opacity-40';
const secondary = 'rounded-xl border border-line bg-surface px-4 py-3 font-bold hover:bg-paper disabled:opacity-40';
const panel = 'rounded-3xl border border-game-line bg-surface game-panel p-5 sm:p-7';
const input = 'w-full rounded-xl border border-line bg-paper px-4 py-3 focus:border-selection-line';
const codePath = (code: string) => '/who-am-i/room/' + code;

function EntryForm({ roomCode }: { roomCode?: string }) {
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(roomCode || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function enter(join: boolean) {
    setBusy(true); setError('');
    try {
      const target = code.trim().toUpperCase();
      if (join && !ROOM_CODE.test(target)) throw new Error('Enter a valid six-character room code.');
      if (join && savedToken(target)) {
        void navigate(codePath(target), { state: { resume: true } });
        return;
      }
      const credentials = await enterRoom(name, join ? target : undefined);
      void navigate(codePath(credentials.code), { state: { token: credentials.token }, replace: Boolean(roomCode) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to connect.'); }
    finally { setBusy(false); }
  }
  return <div className="mx-auto max-w-xl">
    {roomCode && <Link to="/who-am-i" className="text-sm font-bold text-muted">← Who Am I?</Link>}
    <h1 className={(roomCode ? 'mt-4 ' : '') + "text-5xl font-extrabold tracking-tight text-game-accent"}>Who Am I?</h1>
    <p className="mt-3 text-muted">Ask yes-or-no questions and be the first to guess your secret identity.</p>
    <div className={panel + ' mt-8 space-y-5'}>
      {roomCode && <h2 className="text-2xl font-extrabold">Join room {roomCode}</h2>}
      <label className="block font-bold">Your name<input className={input + ' mt-2'} placeholder="Name" maxLength={32} value={name} onChange={e => setName(e.target.value)} /></label>
      {!roomCode && <button className={primary + ' w-full'} disabled={!name.trim() || busy} onClick={() => void enter(false)}>Create room</button>}
      {!roomCode && <div className="border-t border-line pt-5"><label className="block font-bold">Room code<input className={input + ' mt-2 uppercase tracking-widest'} placeholder="ABC234" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} /></label></div>}
      <button className={secondary + ' w-full'} disabled={!name.trim() || !ROOM_CODE.test(code) || busy} onClick={() => void enter(true)}>{busy ? 'Connecting…' : 'Join room'}</button>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
    <p className="mt-4 text-sm text-muted">{WHO_MIN_PLAYERS}–{WHO_MAX_PLAYERS} players · Everyone uses their own phone.</p>
  </div>;
}
export function WhoAmIHome() { return <PageShell deviceLabel="Multiplayer"><EntryForm /></PageShell>; }

function Lobby({ state, send, disabled, confirm }: { state: Snapshot; send: (c: Command) => void; disabled: boolean; confirm: (c: Confirmation) => void }) {
  const host = state.self === state.hostId;
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(window.location.origin + codePath(state.code)); setCopied(true); }
    catch { setCopyError(true); }
  }
  const settings = state.settings || WHO_DEFAULT_SETTINGS;
  return <div className="grid gap-4 md:grid-cols-2">
    <section className={panel}>
      <div className="flex items-center justify-between"><h2 className="text-xl font-extrabold">Room code</h2><span className="text-sm text-muted">{state.players.length}/{WHO_MAX_PLAYERS} players</span></div>
      <div className="my-4 text-5xl font-extrabold tracking-widest">{state.code}</div>
      <button className={secondary + ' w-full'} onClick={() => void copy()}>{copied ? 'Link copied!' : 'Copy invite link'}</button>
      {copyError && <input readOnly className={input + ' mt-3'} value={window.location.origin + codePath(state.code)} onFocus={e => e.target.select()} />}
      <ul className="mt-6 divide-y divide-line">
        {state.players.map(player => <li key={player.id} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0"><p className="break-words font-semibold">{player.name}{player.id === state.self ? ' (you)' : ''}{player.id === state.hostId ? ' · Host' : ''}</p><p className="text-xs text-muted">{player.online ? 'Connected' : 'Offline'}</p></div>
          {host && player.id !== state.self && <button disabled={disabled} className="shrink-0 text-sm font-bold text-danger" onClick={() => confirm({ title: 'Remove player?', description: 'Remove ' + player.name + ' from the lobby?', confirmLabel: 'Remove', onConfirm: () => send({ type: 'kick', playerId: player.id }) })}>Remove</button>}
        </li>)}
      </ul>
    </section>
    <section className={panel + ' space-y-5'}>
      <h2 className="text-xl font-extrabold">Game settings</h2>
      <label className="block font-bold">Difficulty<select disabled={!host || disabled} className={input + ' mt-2 capitalize'} value={settings.difficulty} onChange={e => send({type:'settings',settings:{...settings,difficulty:e.target.value as Difficulty}})}>{DIFFICULTIES.map(d => <option key={d} value={d}>{d[0].toUpperCase()+d.slice(1)}</option>)}</select></label>
      <label className="block font-bold">Suggestion time<select disabled={!host || disabled} className={input + ' mt-2'} value={settings.submissionSeconds} onChange={e => send({type:'settings',settings:{...settings,submissionSeconds:Number(e.target.value)}})}>{WHO_TIMERS.map(n => <option key={n} value={n}>{n===120?'2 minutes':n+' seconds'}</option>)}</select></label>
      <label className="block font-bold">Number of losers<select disabled={!host || disabled} className={input + ' mt-2'} value={settings.losers} onChange={e => send({type:'settings',settings:{...settings,losers:Number(e.target.value)}})}>{Array.from({length:Math.max(1,state.players.length-1)},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>
      {host && <button className={primary + ' w-full'} disabled={disabled || state.players.length<WHO_MIN_PLAYERS} onClick={()=>confirm({title:'Start Who Am I?',description:'The turn order will be randomized, and new players can no longer join.',confirmLabel:'Start',onConfirm:()=>send({type:'start'})})}>Start game</button>}
      <p className="text-sm text-muted">{host ? 'Each player chooses a category on their first turn. Everyone else suggests words; guessing has no timer.' : 'Waiting for the host.'}</p>
    </section>
  </div>;
}

function PlayerTable({state}: {state:Snapshot}){
  const sorted=[...state.players].sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity));
  return <section className={panel + ' overflow-hidden'}>
    <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-extrabold">Players</h2><span className="text-sm text-muted">{state.players.filter(p=>p.rank!==undefined).length}/{state.players.length} guessed</span></div>
    <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-line text-xs uppercase text-muted"><th className="px-2 py-2">Rank</th><th className="px-2 py-2">Player</th><th className="px-2 py-2">Secret word</th></tr></thead><tbody>
      {sorted.map(p=><tr key={p.id} className={'border-b border-line last:border-0 '+(state.turn?.playerId===p.id?'bg-selection':'')}><td className="px-2 py-3 font-extrabold">{p.rank ? '#'+p.rank : state.phase==='finished'&&state.finishedReason==='completed'?'Lost':state.phase==='finished'?'Unsolved':'—'}</td><td className="px-2 py-3 font-semibold break-words">{p.name}{p.id===state.self?' (you)':''}{!p.online&&<span className="block text-xs font-normal text-muted">Offline</span>}</td><td className="px-2 py-3 break-words">{p.word??(p.id===state.self && p.category?'Hidden from you':'Not assigned')}</td></tr>)}
    </tbody></table></div>
  </section>;
}
function Suggestions({state,send,disabled}: {state:Snapshot;send:(c:Command)=>void;disabled:boolean}){
  const [words,setWords]=useState(['','','']);
  const turn=state.turn!;
  const submitted=state.submission?.selfSubmitted;
  if(submitted)return <p className="rounded-xl bg-paper p-4 font-semibold">Suggestions submitted. Waiting for everyone else…</p>;
  return <div className="space-y-3 text-left">
    <p className="text-sm text-muted">Suggest up to five words fitting the category and {state.settings.difficulty} difficulty. The game picks one at random. Submit before time runs out.</p>
    {words.map((word,i)=><label className="block text-sm font-bold" key={i}>Suggestion {i+1}<input className={input+' mt-1'} value={word} disabled={disabled} maxLength={80} placeholder="Secret suggestion" autoComplete="off" onChange={e=>setWords(old=>old.map((w,j)=>j===i?e.target.value:w))}/></label>)}
    {words.length<5&&<button className="text-sm font-bold text-secondary underline" disabled={disabled} onClick={()=>setWords(old=>[...old,''])}>+ Add another suggestion</button>}
    <button className={primary+' w-full'} disabled={disabled} onClick={()=>send({type:'suggest',turnId:turn.id,words:words.map(w=>w.trim()).filter(Boolean)})}>{words.some(w=>w.trim())?'Submit suggestions':'Skip suggestions'}</button>
  </div>;
}
function Gameplay({state,send,disabled,confirm,clockOffset}: {state:Snapshot;send:(c:Command)=>void;disabled:boolean;confirm:(c:Confirmation)=>void;clockOffset:number}){
  const turn=state.turn!;
  const actor=state.players.find(p=>p.id===turn.playerId)!;
  const me=actor.id===state.self, host=state.self===state.hostId;
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{setNow(Date.now());if(turn.stage!=='submitting')return;const timer=window.setInterval(()=>setNow(Date.now()),200);return()=>window.clearInterval(timer);},[turn.stage]);
  const seconds=turn.deadline===null?0:Math.min(state.settings.submissionSeconds,Math.max(0,Math.ceil((turn.deadline-(now+clockOffset))/1000)));
  function next(){ if(host&&!me)confirm({title:'Advance this turn?',description:actor.name+' will keep their word and get another turn later.',confirmLabel:'Next turn',onConfirm:()=>send({type:'next',turnId:turn.id})}); else send({type:'next',turnId:turn.id});}
  return <div className="mx-auto max-w-3xl space-y-4">
    <section className="rounded-3xl border border-game-line bg-game game-panel p-5 text-center sm:p-7">
      <div className="flex items-center justify-between text-xs font-bold text-game-accent"><span>Round {state.round}</span><span>{actor.online?'Current guesser':'Waiting for reconnect'}</span></div>
      <h2 className="mt-3 break-words text-4xl font-extrabold tracking-tight sm:text-5xl">{me?'Your turn!':actor.name}</h2>
      {actor.category&&<p className="mt-2 font-bold text-game-accent">{actor.category}</p>}
      {turn.stage==='category' ? me?<div className="mt-5"><h3 className="mb-3 font-extrabold">Choose your category</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{state.availableCategories.map(category=><button key={category} disabled={disabled} className={secondary+' text-sm'} onClick={()=>send({type:'category',category,turnId:turn.id})}>{category}</button>)}</div></div>:<p className="my-6 font-semibold">{actor.online?'Choosing a category…':'Waiting for '+actor.name+' to reconnect.'}</p> :
       turn.stage==='submitting'?<>
         <div className="my-4 text-5xl font-extrabold tabular-nums" aria-label="Suggestion time remaining">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</div>
         <p className="mb-4 text-sm font-semibold">{state.submission?.submitted??0}/{state.submission?.total??0} players submitted</p>
         {me?<p className="rounded-xl bg-surface/70 p-5 font-semibold">Everyone else is suggesting your secret word. You won't see the suggestions!</p>:<Suggestions key={turn.id} state={state} send={send} disabled={disabled||seconds===0}/>}
       </>:<>
         <div className="my-5 rounded-2xl border border-game-line bg-surface/80 p-6">
           <p className="text-xs font-bold uppercase tracking-widest text-game-accent">{me?'Your secret word':'Secret word for '+actor.name}</p>
           <p className="mt-3 break-words text-4xl font-extrabold sm:text-5xl">{me?'? ? ?':actor.word}</p>
         </div>
         <p className="text-sm text-muted">{actor.online?'Ask a question. Yes: keep asking. No: pass to the next player.':'Waiting for the current player to reconnect.'}</p>
         {(me||host)&&actor.online&&<div className="mt-5 grid grid-cols-2 gap-3"><button className={secondary} disabled={disabled} onClick={next}>No · Next turn</button><button className="rounded-xl bg-success-solid px-4 py-3 font-bold text-on-success hover:bg-success-hover disabled:opacity-40" disabled={disabled} onClick={()=>confirm({title:'Guessed correctly?',description:'Confirm that '+actor.name+' guessed the secret word correctly.',confirmLabel:'Correct',onConfirm:()=>send({type:'correct',turnId:turn.id})})}>Guessed ✓</button></div>}
       </>}
      {host&&!me&&(!actor.online||turn.stage!=='guessing')&&<button className={secondary+' mt-4 w-full'} disabled={disabled} onClick={()=>confirm({title:'Skip '+actor.name+'?',description:'Skip this turn without eliminating the player. They will get another turn.',confirmLabel:'Skip turn',onConfirm:()=>send({type:'skip',turnId:turn.id})})}>Skip turn</button>}
    </section>
    <PlayerTable state={state}/>
  </div>;
}

function Results({state,send,disabled,confirm}: {state:Snapshot;send:(c:Command)=>void;disabled:boolean;confirm:(c:Confirmation)=>void}){
  const winner=state.players.find(p=>p.rank===1);
  const host=state.self===state.hostId;
  const early=state.finishedReason==='ended';
  return <div className="mx-auto max-w-3xl space-y-4">
    <section className="rounded-3xl border border-game-line bg-game game-panel p-6 text-center sm:p-8">
      <p className="font-bold text-game-accent">{early?'Game ended early':'Final results'}</p>
      <h2 className="my-4 break-words text-4xl font-extrabold tracking-tight">{winner?winner.name+' wins!':'No winner yet'}</h2>
      <p className="text-muted">{early?'Here are the results so far.':state.players.filter(p=>p.rank!==undefined).length+' players guessed correctly.'}</p>
      {host?<button className={primary+' mt-6 w-full'} disabled={disabled} onClick={()=>confirm({title:'Play again?',description:'Keep the same room, players and settings. The turn order and words will be chosen again.',confirmLabel:'Play again',onConfirm:()=>send({type:'replay',gameNumber:state.gameNumber})})}>Play again</button>:<p className="mt-6 text-sm text-muted">Waiting for the host to play again.</p>}
    </section>
    <PlayerTable state={state}/>
    <p className="text-center text-sm text-muted">Players who did not reach their first category selection may have no assigned word.</p>
  </div>;
}

export function WhoAmIRoomPage() {
  const { code: rawCode = '' } = useParams();
  const code = rawCode.toUpperCase();
  const location = useLocation();
  const token = (location.state as { token?: string } | null)?.token || savedToken(code);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { state, status, error, send, pending, clockRef } = useRoom(code, token);
  const navigate = useNavigate();
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  useGameNavigationGuard({
    isGameActive: () => !leavingTo && Boolean(state && state.phase !== 'finished'),
    isPlayRoute: path => path.toUpperCase().replace(/\/$/, '') === codePath(code).toUpperCase(),
    isDialogOpen: () => !!confirmation,
    onDismissDialog: () => setConfirmation(null),
    onConfirmExit: destination => setConfirmation({ title: 'Leave this room?', description: 'The room stays open. You can reconnect using the same invite link on this device.', confirmLabel: 'Leave', onConfirm: () => { setLeavingTo(destination === '/' ? '/' : '/who-am-i'); } }),
  });
  // Navigation after the guard has been disabled.
  if (leavingTo) return <LeaveRoom navigate={navigate} destination={leavingTo} />;
  if (!ROOM_CODE.test(code)) return <PageShell deviceLabel="Multiplayer"><p>Invalid room code.</p><Link to="/who-am-i">Back to Who Am I?</Link></PageShell>;
  if (!token || status === 'invalid') return <PageShell deviceLabel="Multiplayer">{error && <p className="mb-4 text-center text-danger">{error}</p>}<EntryForm key={code} roomCode={code} /></PageShell>;
  const disabled = pending || status !== 'connected';

  function confirmEnd(){
    if(!state || disabled)return;
    setConfirmation({title:'End Who Am I?',description:'End the game for everyone and reveal the assigned words and current rankings.',confirmLabel:'End game',onConfirm:()=>send({type:'end',gameNumber:state.gameNumber})});
  }
  const endable=state?.phase==='playing' && state.self===state.hostId;
  return <PageShell deviceLabel="Multiplayer" onEndGame={endable?()=>confirmEnd():undefined}>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-bold text-muted">Who Am I? · {code}</p><h1 className="mt-1 text-4xl font-extrabold tracking-tight">{state?.phase==='playing'?'Playing':state?.phase==='finished'?'Game over':'Lobby'}</h1></div><p role="status" className="text-sm font-semibold text-muted">{status === 'connected' ? 'Connected' : status === 'replaced' ? 'Connected in another tab' : 'Reconnecting…'}</p></div>
    {error && <p role="alert" className="mb-4 rounded-xl bg-danger-soft p-3 text-danger">{error}</p>}
    {!state ? <div className={panel}><p>{status === 'replaced' ? 'Reload this page to reconnect.' : 'Connecting to room…'}</p><Link className="mt-3 block text-secondary underline" to="/who-am-i">Back to Who Am I?</Link></div> : state.phase==='lobby'?<Lobby state={state} send={send} disabled={disabled} confirm={setConfirmation}/>:state.phase==='playing'&&state.turn?<Gameplay state={state} send={send} disabled={disabled} confirm={setConfirmation} clockOffset={clockRef.current}/>:<Results state={state} send={send} disabled={disabled} confirm={setConfirmation}/>}
    {confirmation && <ConfirmDialog confirmation={confirmation} onDismiss={() => setConfirmation(null)} />}
  </PageShell>;
}

function LeaveRoom({ navigate, destination }: { navigate: ReturnType<typeof useNavigate>; destination: string }) {
  useEffect(() => { void navigate(destination, { replace: true }); }, [navigate, destination]);
  return null;
}
