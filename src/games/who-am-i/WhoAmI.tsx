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

const primary = 'rounded-xl bg-ink px-5 py-3 font-bold text-white hover:bg-moss disabled:opacity-40';
const secondary = 'rounded-xl border border-line bg-white px-4 py-3 font-bold hover:bg-paper disabled:opacity-40';
const panel = 'rounded-3xl border border-line bg-white p-5 sm:p-7';
const input = 'w-full rounded-xl border border-line bg-paper px-4 py-3 focus:border-moss';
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
    <Link to={roomCode ? '/who-am-i' : '/'} className="text-sm font-bold text-moss-muted">← {roomCode ? 'Who Am I?' : 'All games'}</Link>
    <h1 className="mt-4 text-5xl font-extrabold tracking-tight">Who Am I?</h1>
    <p className="mt-3 text-moss-muted">Ask yes-or-no questions and be the first to guess your secret identity.</p>
    <div className={panel + ' mt-8 space-y-5'}>
      {roomCode && <h2 className="text-2xl font-extrabold">Join room {roomCode}</h2>}
      <label className="block font-bold">Your name<input className={input + ' mt-2'} placeholder="Name" maxLength={32} value={name} onChange={e => setName(e.target.value)} /></label>
      {!roomCode && <button className={primary + ' w-full'} disabled={!name.trim() || busy} onClick={() => void enter(false)}>Create room</button>}
      {!roomCode && <div className="border-t border-line pt-5"><label className="block font-bold">Room code<input className={input + ' mt-2 uppercase tracking-widest'} placeholder="ABC234" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} /></label></div>}
      <button className={secondary + ' w-full'} disabled={!name.trim() || !ROOM_CODE.test(code) || busy} onClick={() => void enter(true)}>{busy ? 'Connecting…' : 'Join room'}</button>
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
    </div>
    <p className="mt-4 text-sm text-moss-muted">{WHO_MIN_PLAYERS}–{WHO_MAX_PLAYERS} players · Everyone uses their own phone.</p>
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
      <div className="flex items-center justify-between"><h2 className="text-xl font-extrabold">Room code</h2><span className="text-sm text-moss-muted">{state.players.length}/{WHO_MAX_PLAYERS} players</span></div>
      <div className="my-4 text-5xl font-extrabold tracking-widest">{state.code}</div>
      <button className={secondary + ' w-full'} onClick={() => void copy()}>{copied ? 'Link copied!' : 'Copy invite link'}</button>
      {copyError && <input readOnly className={input + ' mt-3'} value={window.location.origin + codePath(state.code)} onFocus={e => e.target.select()} />}
      <ul className="mt-6 divide-y divide-line">
        {state.players.map(player => <li key={player.id} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0"><p className="break-words font-semibold">{player.name}{player.id === state.self ? ' (you)' : ''}{player.id === state.hostId ? ' · Host' : ''}</p><p className="text-xs text-moss-muted">{player.online ? 'Connected' : 'Offline'}</p></div>
          {host && player.id !== state.self && <button disabled={disabled} className="shrink-0 text-sm font-bold text-red-700" onClick={() => confirm({ title: 'Remove player?', description: 'Remove ' + player.name + ' from the lobby?', confirmLabel: 'Remove', onConfirm: () => send({ type: 'kick', playerId: player.id }) })}>Remove</button>}
        </li>)}
      </ul>
    </section>
    <section className={panel + ' space-y-5'}>
      <h2 className="text-xl font-extrabold">Game settings</h2>
      <label className="block font-bold">Difficulty<select disabled={!host || disabled} className={input + ' mt-2 capitalize'} value={settings.difficulty} onChange={e => send({type:'settings',settings:{...settings,difficulty:e.target.value as Difficulty}})}>{DIFFICULTIES.map(d => <option key={d} value={d}>{d[0].toUpperCase()+d.slice(1)}</option>)}</select></label>
      <label className="block font-bold">Turn timer<select disabled={!host || disabled} className={input + ' mt-2'} value={settings.turnSeconds} onChange={e => send({type:'settings',settings:{...settings,turnSeconds:Number(e.target.value)}})}>{WHO_TIMERS.map(n => <option key={n} value={n}>{n===0?'No timer': n===120?'2 minutes':n+' seconds'}</option>)}</select></label>
      <label className="block font-bold">Number of losers<select disabled={!host || disabled} className={input + ' mt-2'} value={settings.losers} onChange={e => send({type:'settings',settings:{...settings,losers:Number(e.target.value)}})}>{Array.from({length:Math.max(1,state.players.length-1)},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>
      <p className="text-sm text-moss-muted">{host ? 'Invite at least two players. Each player chooses a category on their first turn.' : 'Waiting for the host.'}</p>
    </section>
  </div>;
}

export function WhoAmIRoomPage() {
  const { code: rawCode = '' } = useParams();
  const code = rawCode.toUpperCase();
  const location = useLocation();
  const token = (location.state as { token?: string } | null)?.token || savedToken(code);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { state, status, error, send, pending } = useRoom(code, token);
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  useGameNavigationGuard({
    isGameActive: () => !leaving && Boolean(state && state.phase !== 'finished'),
    isPlayRoute: path => path.toUpperCase().replace(/\/$/, '') === codePath(code).toUpperCase(),
    isDialogOpen: () => !!confirmation,
    onDismissDialog: () => setConfirmation(null),
    onConfirmExit: () => setConfirmation({ title: 'Leave this room?', description: 'The room stays open. You can reconnect using the same invite link on this device.', confirmLabel: 'Leave', onConfirm: () => { setLeaving(true); } }),
  });
  // Navigation after the guard has been disabled.
  if (leaving) return <LeaveRoom navigate={navigate} />;
  if (!ROOM_CODE.test(code)) return <PageShell deviceLabel="Multiplayer"><p>Invalid room code.</p><Link to="/who-am-i">Back to Who Am I?</Link></PageShell>;
  if (!token || status === 'invalid') return <PageShell deviceLabel="Multiplayer">{error && <p className="mb-4 text-center text-red-700">{error}</p>}<EntryForm key={code} roomCode={code} /></PageShell>;
  const disabled = pending || status !== 'connected';

  return <PageShell deviceLabel="Multiplayer">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-bold text-moss-muted">Who Am I? · {code}</p><h1 className="mt-1 text-4xl font-extrabold tracking-tight">Lobby</h1></div><p role="status" className="text-sm font-semibold text-moss-muted">{status === 'connected' ? 'Connected' : status === 'replaced' ? 'Connected in another tab' : 'Reconnecting…'}</p></div>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
    {!state ? <div className={panel}><p>{status === 'replaced' ? 'Reload this page to reconnect.' : 'Connecting to room…'}</p><Link className="mt-3 block text-moss underline" to="/who-am-i">Back to Who Am I?</Link></div> : <Lobby state={state} send={send} disabled={disabled} confirm={setConfirmation} />}
    {confirmation && <ConfirmDialog confirmation={confirmation} onDismiss={() => setConfirmation(null)} />}
  </PageShell>;
}

function LeaveRoom({ navigate }: { navigate: ReturnType<typeof useNavigate> }) {
  useEffect(() => { void navigate('/who-am-i', { replace: true }); }, [navigate]);
  return null;
}
