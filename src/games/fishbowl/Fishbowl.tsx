import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { PageShell } from '../../components/PageShell';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import type { Confirmation } from '../../components/ConfirmDialog';
import { useGameNavigationGuard } from '../../hooks/useGameNavigationGuard';
import { DEFAULT_SETTINGS, MIN_PLAYERS, MAX_PLAYERS, MODES, MODE_LABEL, ROOM_CODE } from '../../../shared/fishbowl';
import type { Command, Snapshot } from '../../../shared/fishbowl';
import { enterRoom, savedName, savedToken, useRoom } from './client';

const primary = 'rounded-xl bg-primary px-5 py-3 font-bold text-on-primary hover:bg-primary-hover disabled:opacity-40';
const secondary = 'rounded-xl border border-line bg-surface px-4 py-3 font-bold hover:bg-paper disabled:opacity-40';
const panel = 'rounded-3xl border border-game-line bg-surface game-panel p-5 sm:p-7';
const input = 'w-full rounded-xl border border-line bg-paper px-4 py-3 focus:border-selection-line';
const codePath = (code: string) => '/fishbowl/room/' + code;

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
    {roomCode && <Link to="/fishbowl" className="text-sm font-bold text-muted">← Fishbowl</Link>}
    <h1 className={(roomCode ? 'mt-4 ' : '') + "text-5xl font-extrabold tracking-tight text-game-accent"}>Fishbowl</h1>
    <p className="mt-3 text-muted">Two teams, one bowl of secret cards. Describe, guess and act your way to the win.</p>
    <div className={panel + ' mt-8 space-y-5'}>
      {roomCode && <h2 className="text-2xl font-extrabold">Join room {roomCode}</h2>}
      <label className="block font-bold">Your name<input className={input + ' mt-2'} placeholder="Name" maxLength={32} value={name} onChange={e => setName(e.target.value)} /></label>
      {!roomCode && <button className={primary + ' w-full'} disabled={!name.trim() || busy} onClick={() => void enter(false)}>Create room</button>}
      {!roomCode && <div className="border-t border-line pt-5"><label className="block font-bold">Room code<input className={input + ' mt-2 uppercase tracking-widest'} placeholder="ABC234" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} /></label></div>}
      <button className={secondary + ' w-full'} disabled={!name.trim() || !ROOM_CODE.test(code) || busy} onClick={() => void enter(true)}>{busy ? 'Connecting…' : 'Join room'}</button>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
    <p className="mt-4 text-sm text-muted">{MIN_PLAYERS}–{MAX_PLAYERS} players · Everyone uses their own phone.</p>
  </div>;
}
export function FishbowlHome() { return <PageShell deviceLabel="Multiplayer"><EntryForm /></PageShell>; }

function Lobby({ state, send, disabled, confirm }: { state: Snapshot; send: (c: Command) => void; disabled: boolean; confirm: (c: Confirmation) => void }) {
  const host = state.self === state.hostId;
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(window.location.origin + codePath(state.code)); setCopied(true); }
    catch { setCopyError(true); }
  }
  const settings = state.settings || DEFAULT_SETTINGS;
  return <div className="grid gap-4 md:grid-cols-2">
    <section className={panel}>
      <div className="flex items-center justify-between"><h2 className="text-xl font-extrabold">Room code</h2><span className="text-sm text-muted">{state.players.length}/{MAX_PLAYERS} players</span></div>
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
      <label className="block font-bold">Cards per player<select disabled={!host || disabled} className={input + ' mt-2'} value={settings.cardsPerPlayer} onChange={e => send({ type: 'settings', settings: { ...settings, cardsPerPlayer: Number(e.target.value) } })}>{Array.from({length: 8}, (_, i) => i + 3).map(n => <option key={n}>{n}</option>)}</select></label>
      <label className="block font-bold">Turn duration<select disabled={!host || disabled} className={input + ' mt-2'} value={settings.turnSeconds} onChange={e => send({ type: 'settings', settings: { ...settings, turnSeconds: Number(e.target.value) } })}>{[30,60,90,120].map(n => <option key={n} value={n}>{n < 120 ? n + ' seconds' : '2 minutes'}</option>)}</select></label>
      <fieldset><legend className="mb-2 font-bold">Modes</legend>{MODES.map(mode => <label key={mode} className="flex items-center gap-3 py-2"><input type="checkbox" checked={settings.modes.includes(mode)} disabled={!host || disabled || (settings.modes.length === 1 && settings.modes.includes(mode))} onChange={e => send({ type: 'settings', settings: { ...settings, modes: MODES.filter(m => m === mode ? e.target.checked : settings.modes.includes(m)) } })} />{MODE_LABEL[mode]}</label>)}</fieldset>
      {host ? <><button className={primary + ' w-full'} disabled={disabled || state.players.length < MIN_PLAYERS} onClick={() => confirm({ title: 'Start card submissions?', description: 'New players will no longer be able to join. Everyone must submit their cards before teams are created.', confirmLabel: 'Start', onConfirm: () => send({ type: 'start' }) })}>Start game</button>{state.players.length < MIN_PLAYERS && <p className="text-sm text-muted">At least {MIN_PLAYERS} players are required.</p>}</> : <p className="text-sm text-muted">Waiting for the host.</p>}
    </section>
  </div>;
}

function Submission({ state, send, disabled, confirm }: { state: Snapshot; send: (c: Command) => void; disabled: boolean; confirm: (c: Confirmation) => void }) {
  const [cards, setCards] = useState(() => Array<string>(state.settings.cardsPerPlayer).fill(''));
  const submitted = state.players.find(p => p.id === state.self)?.submitted;
  const done = state.players.filter(p => p.submitted).length;
  return <div className="grid gap-4 md:grid-cols-2">
    <section className={panel}>
      <h2 className="text-2xl font-extrabold">{submitted ? 'Cards submitted!' : 'Write your secret cards'}</h2>
      {submitted ? <p className="mt-3 text-muted">Waiting for everyone else. Your cards cannot be edited or seen by other players.</p> : <>
        <p className="mt-2 text-sm text-muted">Enter exactly {state.settings.cardsPerPlayer} words or phrases. Celebrity names and inside jokes are welcome!</p>
        <div className="mt-6 space-y-3">{cards.map((card, i) => <label className="block text-sm font-bold" key={i}>Card {i + 1}<input className={input + ' mt-1'} value={card} maxLength={100} placeholder="Secret word or phrase" autoComplete="off" onChange={e => setCards(old => old.map((value, j) => i === j ? e.target.value : value))}/></label>)}</div>
        <button className={primary + ' mt-6 w-full'} disabled={disabled || cards.some(card => !card.trim())} onClick={() => confirm({ title: 'Submit cards?', description: 'Your cards stay private and cannot be edited after submission.', confirmLabel: 'Submit', onConfirm: () => send({ type: 'submit', cards }) })}>Submit cards</button>
      </>}
    </section>
    <section className={panel}><h2 className="text-xl font-extrabold">Submission progress</h2><p className="mt-2 font-bold text-secondary">{done} of {state.players.length} ready</p><div className="my-4 h-2 overflow-hidden rounded-full bg-paper"><div className="h-full bg-game-accent transition-all" style={{ width: (done / state.players.length * 100) + '%' }}/></div>
      <ul className="divide-y divide-line">{state.players.map(p => <li key={p.id} className="flex justify-between gap-3 py-3"><span className="break-words font-semibold">{p.name}{p.id === state.self ? ' (you)' : ''}</span><span className="shrink-0 text-sm text-muted">{p.submitted ? '✓ Submitted' : p.online ? 'Writing…' : 'Offline'}</span></li>)}</ul>
    </section>
  </div>;
}

function Teams({ state, send, disabled, confirm }: { state: Snapshot; send: (c: Command) => void; disabled: boolean; confirm: (c: Confirmation) => void }) {
  const [selected, setSelected] = useState('');
  const host = state.self === state.hostId;
  const selectedPlayer = state.players.find(p => p.id === selected);
  const blue = state.players.filter(p => p.team === 'blue');
  const green = state.players.filter(p => p.team === 'green');
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-muted">{state.cardsRemaining} secret cards · {host ? 'Shuffle teams or select one player from each team to swap.' : 'Waiting for the host to start.'}</p>
      {host && <button className={secondary} disabled={disabled} onClick={() => { setSelected(''); send({ type: 'shuffle' }); }}>Shuffle teams</button>}
    </div>
    <div className="grid gap-4 sm:grid-cols-2">{(['blue','green'] as const).map(team => {
      const players = team === 'blue' ? blue : green;
      const larger = players.length > (team === 'blue' ? green : blue).length;
      return <section key={team} className={'rounded-3xl border p-5 ' + (team === 'blue' ? 'border-team-blue-line bg-team-blue' : 'border-team-green-line bg-team-green')}>
        <h2 className={'text-2xl font-extrabold ' + (team === 'blue' ? 'text-team-blue-ink' : 'text-team-green-ink')}>{team === 'blue' ? 'Team Blue' : 'Team Green'} <span className="text-sm">({players.length})</span></h2>
        <ul className="mt-4 space-y-2">{players.map(p => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface/80 p-3">
          <button className={'flex-1 text-left font-bold disabled:cursor-default ' + (p.id === selected ? 'text-brand' : '')} disabled={!host || disabled} onClick={() => { if (selectedPlayer && selectedPlayer.team !== p.team) { send({ type: 'swap', first: selectedPlayer.id, second: p.id }); setSelected(''); } else setSelected(selected === p.id ? '' : p.id); }}>{p.name}{p.id === state.self ? ' (you)' : ''}{p.id === selected ? ' ✓' : ''}</button>
          {!p.online && <span className="text-xs text-muted">Offline</span>}
          {host && larger && <button className="text-sm font-bold text-secondary underline" disabled={disabled} onClick={() => { setSelected(''); send({type:'move',playerId:p.id}); }}>Move</button>}
        </li>)}</ul>
      </section>;
    })}</div>
    {host && <button className={primary + ' w-full'} disabled={disabled} onClick={() => confirm({ title: 'Start Fishbowl?', description: 'Teams will be locked and Team Blue will go first.', confirmLabel: 'Start', onConfirm: () => send({ type: 'play' }) })}>Start playing</button>}
  </div>;
}

const MODE_INSTRUCTIONS = {
  description: 'Describe the card without saying the words on it.',
  password: 'Give a single-word clue. Your team guesses aloud.',
  charades: 'Act out the card without speaking.',
};
function Scoreboard({ state }: { state: Snapshot }) {
  return <div className="grid grid-cols-2 gap-3" aria-label="Team scores">
    <div className="rounded-2xl border border-team-blue-line bg-team-blue p-4 text-team-blue-ink"><p className="text-sm font-bold">Team Blue</p><p className="mt-1 text-4xl font-extrabold tabular-nums">{state.scores.blue}</p></div>
    <div className="rounded-2xl border border-team-green-line bg-team-green p-4 text-team-green-ink"><p className="text-sm font-bold">Team Green</p><p className="mt-1 text-4xl font-extrabold tabular-nums">{state.scores.green}</p></div>
  </div>;
}
function Gameplay({ state, send, disabled, connected, clockOffset }: { state: Snapshot; send: (c: Command) => void; disabled: boolean; connected: boolean; clockOffset: number }) {
  const turn = state.turn!;
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 200); return () => window.clearInterval(timer); }, []);
  const clock = Math.min(state.settings.turnSeconds, Math.max(0, Math.ceil(((turn.deadline ?? (now + clockOffset)) - (now + clockOffset)) / 1000)));
  const actor = state.players.find(p => p.id === turn.actorId);
  const me = actor?.id === state.self;
  const started = turn.deadline !== null;
  const prompt = connected && clock > 0 ? state.prompt : undefined;
  const team = turn.team === 'blue' ? 'Team Blue' : 'Team Green';
  const myTeam = state.players.find(p => p.id === state.self)?.team;
  return <div className="mx-auto max-w-2xl space-y-4">
    <div className={'sticky z-10 bg-paper pb-3 ' + (state.self === state.hostId ? 'top-[73px]' : 'top-0')}><Scoreboard state={state}/></div>
    <section className="rounded-3xl border border-game-line bg-game game-panel p-5 text-center sm:p-7">
      <div className="flex flex-wrap justify-between gap-2 text-sm font-bold text-muted"><span>{MODE_LABEL[turn.mode]}</span><span>{state.cardsRemaining} cards left</span></div>
      <div className={'mx-auto mt-6 inline-block rounded-full px-4 py-2 text-sm font-bold ' + (turn.team === 'blue' ? 'bg-team-blue text-team-blue-ink' : 'bg-team-green text-team-green-ink')}>{team} guesses</div>
      <h2 className="mt-4 break-words text-3xl font-extrabold tracking-tight">{me ? 'Your turn!' : actor?.name + ' is up'}</h2>
      <p className="mt-2 text-sm text-muted">{MODE_INSTRUCTIONS[turn.mode]}</p>
      {started ? <div className={'my-4 text-6xl sm:text-7xl font-extrabold tabular-nums ' + (clock <= 10 ? 'text-danger' : '')} aria-label="Time remaining">{Math.floor(clock / 60)}:{String(clock % 60).padStart(2, '0')}</div> : <div className="my-6 text-4xl font-extrabold tabular-nums">{state.settings.turnSeconds}s</div>}
      {!started ? me ? <button className={primary + ' w-full'} disabled={disabled} onClick={() => send({ type: 'ready', turnId: turn.id })}>Ready · Start timer</button> : <p className="rounded-xl bg-paper p-4 font-semibold">{actor?.online ? 'Waiting for ' + actor.name + ' to start…' : 'Actor is offline. Finding a replacement shortly…'}</p>
       : me ? prompt ? <>
         <div className="my-4 min-h-28 rounded-2xl border border-game-line bg-surface p-5 sm:min-h-36 sm:p-6 flex items-center justify-center"><span className="break-words min-w-0 text-3xl font-extrabold">{prompt.text}</span></div>
         <div className="grid grid-cols-2 gap-3"><button className={secondary} disabled={disabled} onClick={() => send({type:'pass',turnId:turn.id,cardId:prompt.id})}>Pass</button><button className="rounded-xl bg-success-solid px-4 py-3 font-bold text-on-success hover:bg-success-hover disabled:opacity-40" disabled={disabled} onClick={() => send({type:'correct',turnId:turn.id,cardId:prompt.id})}>Correct +1</button></div>
       </> : <p className="rounded-xl bg-paper p-4 font-semibold">{clock === 0 ? 'Time is up! Preparing next turn…' : 'Reconnecting to the game…'}</p>
       : <p className="rounded-xl bg-paper p-4 text-lg font-bold">{clock === 0 ? 'Time is up! Preparing next turn…' : myTeam === turn.team ? 'Guess out loud!' : 'Watch the other team play.'}</p>}
    </section>
    <p className="text-center text-sm text-muted">You are on {myTeam === 'blue' ? 'Team Blue' : 'Team Green'}.</p>
  </div>;
}
function Results({ state }: { state: Snapshot }) {
  return <div className="mx-auto max-w-2xl space-y-4">
    <Scoreboard state={state}/>
    <section className="rounded-3xl border border-game-line bg-game game-panel p-5 text-center sm:p-7"><p className="font-bold text-muted">Final result</p><h2 className="my-5 text-4xl font-extrabold tracking-tight">{state.winner === 'draw' ? "It's a draw!" : state.winner === 'blue' ? 'Team Blue wins!' : 'Team Green wins!'}</h2>
      <Link className={primary + ' inline-block'} to="/fishbowl">Play again</Link>
    </section>
    <div className="grid grid-cols-2 gap-3">{(['blue','green'] as const).map(team => <section key={team} className={panel}><h3 className="mb-3 font-extrabold">{team === 'blue' ? 'Team Blue' : 'Team Green'}</h3>{state.players.filter(p => p.team === team).map(p => <p key={p.id} className="break-words py-1">{p.name}</p>)}</section>)}</div>
  </div>;
}

export function FishbowlRoomPage() {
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
    onConfirmExit: destination => setConfirmation({ title: 'Leave this room?', description: 'The room stays open. You can reconnect using the same invite link on this device.', confirmLabel: 'Leave', onConfirm: () => { setLeavingTo(destination === '/' ? '/' : '/fishbowl'); } }),
  });
  // Navigation after the guard has been disabled.
  if (leavingTo) return <LeaveRoom navigate={navigate} destination={leavingTo} />;
  if (!ROOM_CODE.test(code)) return <PageShell deviceLabel="Multiplayer"><p>Invalid room code.</p><Link to="/fishbowl">Back to Fishbowl</Link></PageShell>;
  if (!token || status === 'invalid') return <PageShell deviceLabel="Multiplayer">{error && <p className="mb-4 text-center text-danger">{error}</p>}<EntryForm key={code} roomCode={code} /></PageShell>;
  const disabled = pending || status !== 'connected';
  const endable = state?.self === state?.hostId && Boolean(state && ['submission','teams','playing'].includes(state.phase));
  return <PageShell deviceLabel="Multiplayer" onEndGame={endable ? () => setConfirmation({ title: 'End Fishbowl?', description: 'End the game for everyone and display the current scores and winner.', confirmLabel: 'End game', onConfirm: () => send({type:'end'}) }) : undefined}>
    <div className={ (state?.phase === 'playing' ? 'mb-3' : 'mb-6') + ' flex flex-wrap items-end justify-between gap-3' }><div><p className="text-sm font-bold text-muted">Fishbowl · {code}</p><h1 className={(state?.phase === 'playing' ? 'text-2xl' : 'text-4xl') + ' mt-1 font-extrabold tracking-tight'}> {state?.phase === 'lobby' ? 'Lobby' : state?.phase === 'submission' ? 'Secret cards' : state?.phase === 'teams' ? 'Your teams' : state?.phase === 'finished' ? 'Game over' : 'Fishbowl'} </h1></div><p role="status" className="text-sm font-semibold text-muted">{status === 'connected' ? 'Connected' : status === 'replaced' ? 'Connected in another tab' : 'Reconnecting…'}</p></div>
    {error && <p role="alert" className="mb-4 rounded-xl bg-danger-soft p-3 text-danger">{error}</p>}
    {!state ? <div className={panel}><p>{status === 'replaced' ? 'Reload this page to reconnect.' : 'Connecting to room…'}</p><Link className="mt-3 block text-secondary underline" to="/fishbowl">Back to Fishbowl</Link></div> : state.phase === 'lobby' ? <Lobby state={state} send={send} disabled={pending || status !== 'connected'} confirm={setConfirmation} /> : state.phase === 'submission' ? <Submission state={state} send={send} disabled={pending || status !== 'connected'} confirm={setConfirmation} /> : state.phase === 'teams' ? <Teams state={state} send={send} disabled={disabled} confirm={setConfirmation} /> : state.phase === 'playing' && state.turn ? <Gameplay state={state} send={send} disabled={disabled} connected={status === 'connected'} clockOffset={clockRef.current} /> : <Results state={state} />}
    {confirmation && <ConfirmDialog confirmation={confirmation} onDismiss={() => setConfirmation(null)} />}
  </PageShell>;
}

function LeaveRoom({ navigate, destination }: { navigate: ReturnType<typeof useNavigate>; destination: string }) {
  useEffect(() => { void navigate(destination, { replace: true }); }, [navigate, destination]);
  return null;
}
