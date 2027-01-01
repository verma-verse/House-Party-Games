import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import type { Command, GameSettings, NarrationPackId, PublicEvent, Snapshot } from '../../../shared/mafia.ts';
import { MAX_PLAYERS, MIN_PLAYERS, ROOM_CODE } from '../../../shared/mafia.ts';
import { PageShell } from '../../components/PageShell';
import { enterRoom, savedName, savedToken, useRoom } from './client';
import { buildNarrationContext } from './narration/context';
import { isTimeCriticalPublicEvent, speakPublicEvent, stopNarration } from './narration/controller';
import { NARRATION_PACK_LIST } from './narration/packs';

const primary = 'rounded-xl bg-ink px-5 py-3 font-bold text-white hover:bg-moss disabled:cursor-not-allowed disabled:opacity-40';
const secondary = 'rounded-xl border border-line bg-white px-4 py-3 font-bold hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40';
const panel = 'rounded-3xl border border-line bg-white p-5 sm:p-7';
const field = 'w-full rounded-xl border border-line bg-paper px-4 py-3 focus:border-moss disabled:opacity-50';
const roleLabels: Record<string, string> = {
  MAFIA: 'Mafia',
  VILLAGER: 'Villager',
  DOCTOR: 'Doctor',
  DETECTIVE: 'Detective',
  WITCH: 'Witch',
  SUICIDE_BOMBER: 'Suicide Bomber',
};
const roleForStep: Record<string, string> = {
  WITCH: 'WITCH',
  MAFIA: 'MAFIA',
  DETECTIVE: 'DETECTIVE',
  DOCTOR: 'DOCTOR',
};

function roomPath(code: string) {
  return '/mafia/room/' + code;
}

function EntryForm({ roomCode }: { roomCode?: string }) {
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(roomCode ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function enter(join: boolean) {
    setBusy(true);
    setError('');
    try {
      const target = code.trim().toUpperCase();
      if (join && !ROOM_CODE.test(target)) throw new Error('Enter a valid six-character room code.');
      if (join && savedToken(target)) {
        void navigate(roomPath(target), { state: { resume: true } });
        return;
      }
      const credentials = await enterRoom(name, join ? target : undefined);
      void navigate(roomPath(credentials.code), { state: { token: credentials.token } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      {roomCode && <Link to="/mafia" className="text-sm font-bold text-moss-muted">← Mafia</Link>}
      <h1 className={(roomCode ? 'mt-4 ' : '') + 'text-5xl font-extrabold tracking-tight'}>Mafia</h1>
      <p className="mt-3 text-moss-muted">A moderator-free social deduction game. Everyone plays on their own phone.</p>
      <div className={panel + ' mt-8 space-y-5'}>
        {roomCode && <h2 className="text-2xl font-extrabold">Join room {roomCode}</h2>}
        <label className="block font-bold">Your name
          <input className={field + ' mt-2'} placeholder="Name" maxLength={32} autoComplete="name" value={name} onChange={event => setName(event.target.value)} />
        </label>
        {!roomCode && <button className={primary + ' w-full'} disabled={!name.trim() || busy} onClick={() => void enter(false)}>
          {busy ? 'Connecting…' : 'Create room'}
        </button>}
        {!roomCode && <div className="border-t border-line pt-5">
          <label className="block font-bold">Room code
            <input className={field + ' mt-2 uppercase tracking-widest'} placeholder="ABC234" maxLength={6} value={code} onChange={event => setCode(event.target.value.toUpperCase())} />
          </label>
        </div>}
        <button className={secondary + ' w-full'} disabled={!name.trim() || !ROOM_CODE.test(code.trim().toUpperCase()) || busy} onClick={() => void enter(true)}>
          {busy ? 'Connecting…' : 'Join room'}
        </button>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      </div>
      <p className="mt-4 text-sm text-moss-muted">{MIN_PLAYERS}–{MAX_PLAYERS} players · One phone per player · Public narration plays on the host's device.</p>
    </div>
  );
}

export function MafiaHome() {
  return <PageShell deviceLabel="Multiplayer"><EntryForm /></PageShell>;
}

export function MafiaRoomPage() {
  const { code = '' } = useParams();
  const location = useLocation();
  const tokenFromState = (location.state as { token?: string } | null)?.token ?? '';
  const token = tokenFromState || savedToken(code);
  return (
    <PageShell deviceLabel="Mafia">
      {!code || !token ? <EntryForm roomCode={code || undefined} /> : <ConnectedRoom code={code} token={token} />}
    </PageShell>
  );
}

function ConnectedRoom({ code, token }: { code: string; token: string }) {
  const { state, status, error, send, pending } = useRoom(code, token);
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (leaving && status === 'invalid') void navigate('/mafia', { replace: true });
  }, [leaving, status, navigate]);
  if (!state) {
    return <div className={panel + ' mx-auto max-w-xl'}>
      <p className="font-bold">{status === 'invalid' ? 'This room session is no longer valid.' : status === 'disconnected' || status === 'replaced' ? 'You are disconnected from the room.' : 'Connecting to the room…'}</p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {(status === 'disconnected' || status === 'replaced') && <button className={primary + ' mt-4 w-full'} onClick={() => window.location.reload()}>Reconnect now</button>}
      <Link className="mt-4 inline-block text-sm font-bold text-moss" to="/mafia">Back to Mafia</Link>
    </div>;
  }

  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <Link to="/mafia" className="text-sm font-bold text-moss-muted">← Mafia</Link>
        <h1 className="mt-1 text-4xl font-extrabold tracking-tight">Room {state.code}</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className={'rounded-full px-3 py-1 text-xs font-bold ' + (status === 'connected' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800')}>
          {status === 'connected' ? 'Connected' : status === 'replaced' ? 'Session replaced' : 'Reconnecting…'}
        </span>
        {status !== 'connected' && <button type="button" className={secondary} onClick={() => window.location.reload()}>Reconnect now</button>}
        {(state.phase === 'lobby' || state.phase === 'game_over') && <button
          type="button"
          className={secondary}
          disabled={pending || status !== 'connected' || leaving}
          onClick={() => {
            if (window.confirm('Leave this room? You can rejoin with the room code or invite link.')) {
              setLeaving(true);
              send({ type: 'LEAVE' });
            }
          }}
        >Leave room</button>}
      </div>
    </header>

    <NarrationControl state={state} status={status} />
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p>}

    {state.phase === 'lobby' && <Lobby state={state} send={send} disabled={pending || status !== 'connected'} />}
    {state.phase !== 'lobby' && state.phase !== 'game_over' && <Game state={state} send={send} disabled={pending || status !== 'connected'} />}
    {state.phase === 'game_over' && <GameOver state={state} send={send} disabled={pending || status !== 'connected'} />}
  </div>;
}

function NarrationControl({ state, status }: { state: Snapshot; status: string }) {
  const [enabled, setEnabled] = useState(false);
  const lastSeenEventId = useRef(0);
  const queue = useRef<PublicEvent[]>([]);
  const processing = useRef(false);
  const generation = useRef(0);
  const currentEvent = useRef<PublicEvent | null>(null);
  const enabledRef = useRef(enabled);
  const connected = status === 'connected';
  const connectedRef = useRef(connected);
  const initialized = useRef(false);
  const previousPhase = useRef(state.phase);
  const previousGameId = useRef(state.gameId);
  const previousHostId = useRef(state.hostId);
  const stateRef = useRef(state);
  const maxEventId = state.publicEvents.reduce((max, event) => Math.max(max, event.id), 0);
  stateRef.current = state;
  enabledRef.current = enabled;
  connectedRef.current = connected;

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      if (state.phase !== 'lobby') {
        enabledRef.current = state.isHost;
        setEnabled(state.isHost);
        lastSeenEventId.current = maxEventId;
      }
      previousPhase.current = state.phase;
      previousGameId.current = state.gameId;
      previousHostId.current = state.hostId;
      return;
    }
    const gameChanged = previousGameId.current !== state.gameId;
    const hostChanged = previousHostId.current !== state.hostId;
    const enteringGame = previousPhase.current === 'lobby' && state.phase !== 'lobby';
    if (gameChanged || hostChanged || enteringGame) {
      const nextEnabled = state.phase !== 'lobby' && state.isHost;
      enabledRef.current = nextEnabled;
      setEnabled(nextEnabled);
      queue.current = [];
      currentEvent.current = null;
      generation.current += 1;
      stopNarration();
      if (!enteringGame || gameChanged || hostChanged) {
        if (hostChanged && !gameChanged && state.phase !== 'night') {
          const latestHostEvent = [...state.publicEvents].reverse().find(event => event.type === 'HOST_CHANGED');
          lastSeenEventId.current = latestHostEvent ? latestHostEvent.id - 1 : maxEventId;
        } else {
          lastSeenEventId.current = maxEventId;
        }
      }
    }
    previousPhase.current = state.phase;
    previousGameId.current = state.gameId;
    previousHostId.current = state.hostId;
  }, [state.gameId, state.hostId, state.phase, state.isHost]);

  const wasConnected = useRef(connected);
  useEffect(() => {
    if (!connected) {
      wasConnected.current = false;
      queue.current = [];
      currentEvent.current = null;
      generation.current += 1;
      lastSeenEventId.current = Math.max(lastSeenEventId.current, maxEventId);
      stopNarration();
    } else if (!wasConnected.current) {
      wasConnected.current = true;
      queue.current = [];
      currentEvent.current = null;
      generation.current += 1;
      lastSeenEventId.current = maxEventId;
      stopNarration();
    }
  }, [connected]);

  useEffect(() => () => {
    generation.current += 1;
    queue.current = [];
    currentEvent.current = null;
    stopNarration();
  }, []);

  async function drainQueue() {
    if (processing.current) return;
    processing.current = true;
    const run = generation.current;
    try {
      while (queue.current.length && run === generation.current && enabledRef.current && connectedRef.current) {
        const event = queue.current.shift()!;
        currentEvent.current = event;
        const latestState = stateRef.current;
        const ctx = buildNarrationContext(latestState, event);
        await speakPublicEvent(event, ctx, latestState.settings.narrationPack ?? 'classic');
        if (currentEvent.current?.id === event.id) currentEvent.current = null;
        if (run !== generation.current) return;
      }
    } finally {
      processing.current = false;
      if (queue.current.length && enabledRef.current && connectedRef.current) void drainQueue();
    }
  }

  useEffect(() => {
    if (!enabledRef.current || !connectedRef.current) {
      lastSeenEventId.current = Math.max(lastSeenEventId.current, maxEventId);
      return;
    }
    const freshEvents = state.publicEvents.filter(event => event.id > lastSeenEventId.current).sort((a,b)=>a.id-b.id);
    for (const event of freshEvents) {
      lastSeenEventId.current = event.id;
      if (isTimeCriticalPublicEvent(event)) {
        queue.current = [];
        currentEvent.current = null;
        generation.current += 1;
        stopNarration();
        queue.current.push(event);
      } else queue.current.push(event);
    }
    void drainQueue();
  }, [enabled, connected, state.publicEvents]);

  function toggle() {
    const next = !enabledRef.current;
    enabledRef.current = next;
    setEnabled(next);
    queue.current = [];
    currentEvent.current = null;
    generation.current += 1;
    lastSeenEventId.current = maxEventId;
    stopNarration();
  }

  return (
    <div className={(state.phase === 'lobby' ? 'hidden ' : '') + 'flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3'}>
      <div>
        <p className="font-bold">Game announcements</p>
        <p className="text-xs text-moss-muted">{enabled
          ? 'This device will speak public game announcements.'
          : 'Announcements are muted on this device. You can enable them at any time.'}</p>
      </div>
      <button type="button" className={enabled ? secondary : primary} onClick={toggle}>
        {enabled ? 'Mute announcements' : 'Enable announcements'}
      </button>
    </div>
  );
}

function Lobby({ state, send, disabled }: { state: Snapshot; send: (command: Command) => void; disabled: boolean }) {
  const [copied, setCopied] = useState(false);
  const host = state.isHost;
  const me = state.players.find(player => player.id === state.self);
  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.origin + roomPath(state.code));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={panel}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold">Players</h2>
          <span className="text-sm text-moss-muted">{state.players.length}/{MAX_PLAYERS}</span>
        </div>
        <p className="my-4 text-4xl font-extrabold tracking-[0.2em]">{state.code}</p>
        <button className={secondary + ' w-full'} onClick={() => void copyInvite()}>{copied ? 'Invite link copied' : 'Copy invite link'}</button>
        <ul className="mt-5 divide-y divide-line">
          {state.players.map(player => (
            <li key={player.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="break-words font-semibold">{player.name}{player.id === state.self ? ' (you)' : ''}{player.id === state.hostId ? ' · Host' : ''}</p>
                <p className="text-xs text-moss-muted">{player.online ? (player.ready ? 'Connected · Ready' : 'Connected · Not ready') : 'Absent · may reconnect'}</p>
              </div>
              {host && player.id !== state.self && !player.online && <button disabled={disabled} className="shrink-0 text-sm font-bold text-red-700" onClick={() => send({ type: 'REMOVE_PLAYER', playerId: player.id })}>Remove</button>}
            </li>
          ))}
        </ul>
        <div className="mt-5 border-t border-line pt-4">
          <button className={me?.ready ? secondary + ' w-full' : primary + ' w-full'} disabled={disabled} onClick={() => send({ type: 'READY', ready: !me?.ready })}>
            {me?.ready ? 'Not ready' : 'I am ready'}
          </button>
          <p className="mt-2 text-xs text-moss-muted">{state.readyCount} of {state.players.length} players marked ready. Only connected players are required to be ready to start.</p>
        </div>
      </section>
      <SettingsEditor state={state} send={send} disabled={disabled} />
      {host && <section className={panel + ' md:col-span-2'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold">Start game</h2>
            <p className="mt-1 text-sm text-moss-muted">At least {MIN_PLAYERS} players are required. Everyone connected must be ready.</p>
          </div>
          <button className={primary} disabled={disabled || !state.canStart} onClick={() => send({ type: 'START' })}>Start Mafia</button>
        </div>
      </section>}
      {!host && <section className={panel + ' md:col-span-2'}>
        <p className="font-semibold">Waiting for the host to configure the game and start.</p>
      </section>}
    </div>
  );
}

function SettingsEditor({ state, send, disabled }: { state: Snapshot; send: (command: Command) => void; disabled: boolean }) {
  const [settings, setSettings] = useState<GameSettings>(state.settings);
  useEffect(() => {
    setSettings(state.settings);
  }, [
    state.settings.mafiaCount,
    state.settings.includeWitch,
    state.settings.includeSuicideBomber,
    state.settings.nightActionSeconds,
    state.settings.discussionMinutes,
    state.settings.restrictConsecutiveTargets,
    state.settings.narrationPack,
  ]);
  const maximumMafia = state.players.length - 3 - Number(settings.includeWitch) - Number(settings.includeSuicideBomber);
  const valid = Number.isInteger(settings.mafiaCount) && settings.mafiaCount >= 1 && settings.mafiaCount <= maximumMafia
    && settings.nightActionSeconds >= 10 && settings.nightActionSeconds <= 45
    && settings.discussionMinutes >= 1 && settings.discussionMinutes <= 5;
  const changed = JSON.stringify(settings) !== JSON.stringify(state.settings);
  function update(patch: Partial<GameSettings>) {
    setSettings(current => {
      const next = { ...current, ...patch };
      const max = state.players.length - 3 - Number(next.includeWitch) - Number(next.includeSuicideBomber);
      if (next.mafiaCount > max) next.mafiaCount = Math.max(1, max);
      return next;
    });
  }

  return (
    <section className={panel + ' space-y-5'}>
      <h2 className="text-xl font-extrabold">Game settings</h2>
      <label className="block text-sm font-bold">Mafia members
        <input className={field + ' mt-2'} type="number" min={1} max={Math.max(1, maximumMafia)} value={settings.mafiaCount} disabled={!state.isHost || disabled} onChange={event => update({ mafiaCount: Number(event.target.value) })} />
      </label>
      <div className="space-y-3">
        <label className="flex items-start gap-3 text-sm">
          <input className="mt-1" type="checkbox" checked={settings.includeWitch} disabled={!state.isHost || disabled || (state.players.length < 7 && !settings.includeWitch)} onChange={event => update({ includeWitch: event.target.checked })} />
          <span><strong>Include Witch</strong><span className="block text-xs text-moss-muted">Available from 7 players. Can nullify one role's power each night.</span></span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input className="mt-1" type="checkbox" checked={settings.includeSuicideBomber} disabled={!state.isHost || disabled || (state.players.length < 8 && !settings.includeSuicideBomber)} onChange={event => update({ includeSuicideBomber: event.target.checked })} />
          <span><strong>Include Suicide Bomber</strong><span className="block text-xs text-moss-muted">Available from 8 players. Can detonate once during discussion.</span></span>
        </label>
      </div>
      <label className="block text-sm font-bold">Night action duration (seconds)
        <input className={field + ' mt-2'} type="number" min={10} max={45} step="any" value={settings.nightActionSeconds} disabled={!state.isHost || disabled} onChange={event => update({ nightActionSeconds: Number(event.target.value) })} />
      </label>
      <label className="block text-sm font-bold">Discussion warning (minutes)
        <input className={field + ' mt-2'} type="number" min={1} max={5} step="any" value={settings.discussionMinutes} disabled={!state.isHost || disabled} onChange={event => update({ discussionMinutes: Number(event.target.value) })} />
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input className="mt-1" type="checkbox" checked={settings.restrictConsecutiveTargets} disabled={!state.isHost || disabled} onChange={event => update({ restrictConsecutiveTargets: event.target.checked })} />
        <span><strong>Prevent consecutive-night targeting</strong><span className="block text-xs text-moss-muted">A night-action role or Mafia team cannot select the same target on consecutive nights.</span></span>
      </label>
      <label className="block text-sm font-bold">God personality
        <select
          className={field + ' mt-2'}
          value={settings.narrationPack ?? 'classic'}
          disabled={!state.isHost || disabled}
          onChange={event => update({ narrationPack: event.target.value as NarrationPackId })}
        >
          {NARRATION_PACK_LIST.map(pack => (
            <option key={pack.id} value={pack.id}>{pack.label}</option>
          ))}
        </select>
        <span className="mt-1 block text-xs font-normal text-moss-muted">Sets the voice tone and witty narration style for game announcements. Packs marked (18+) include explicit language.</span>
      </label>
      {state.isHost && <div className="space-y-2 border-t border-line pt-4">
        <button className={primary + ' w-full'} disabled={disabled || !valid || !changed} onClick={() => send({ type: 'CONFIGURE', settings })}>Save settings</button>
        <p className="text-xs text-moss-muted">Changing settings clears every player's ready status. The group must mark ready again.</p>
        {!valid && <p className="text-xs font-semibold text-red-700">Check the Mafia count and timer ranges before saving.</p>}
      </div>}
      <p className="text-xs text-moss-muted">At least one Villager must remain. Settings are locked after the game starts.</p>
    </section>
  );
}

function Game({ state, send, disabled }: { state: Snapshot; send: (command: Command) => void; disabled: boolean }) {
  const player = state.players.find(candidate => candidate.id === state.self);
  return (
    <div className="space-y-4">
      <section className={panel + ' flex flex-wrap items-center justify-between gap-3'}>
        <div>
          <p className="text-sm font-semibold text-moss-muted">Your secret character</p>
          <h2 className="mt-1 text-3xl font-extrabold">{state.myRole ? roleLabels[state.myRole] : 'Assigned'}</h2>
          <p className="mt-1 text-sm text-moss-muted">{player?.alive ? 'You are alive.' : 'You have been eliminated. You may continue watching the game.'}</p>
        </div>
        <div className="text-right text-sm text-moss-muted">
          <p>Night {state.nightNumber || 1}</p>
          <p>{state.players.filter(person => person.alive).length} alive</p>
        </div>
      </section>
      {state.myRole === 'DETECTIVE' && state.myInvestigationResult && <section className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-blue-800">Private investigation result</p>
        <p className="mt-1 text-2xl font-extrabold text-blue-950">
          {state.myInvestigationResult === 'MAFIA' ? 'Mafia' : state.myInvestigationResult === 'NOT_MAFIA' ? 'Not Mafia' : 'Your powers were nullified'}
        </p>
        <p className="mt-1 text-xs text-blue-800">Only you can see this result. It is never spoken aloud.</p>
      </section>}
      {state.phase === 'night' && state.night && <NightPanel state={state} send={send} disabled={disabled} />}
      {state.phase === 'discussion' && <DiscussionPanel state={state} send={send} disabled={disabled} />}
      <PlayerList state={state} />
    </div>
  );
}

function NightPanel({ state, send, disabled }: { state: Snapshot; send: (command: Command) => void; disabled: boolean }) {
  const [clientNow, setClientNow] = useState(Date.now());
  const [serverOffset, setServerOffset] = useState(state.serverNow - Date.now());
  useEffect(() => setServerOffset(state.serverNow - Date.now()), [state.serverNow]);
  useEffect(() => {
    const timer = setInterval(() => setClientNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const night = state.night!;
  const targetTime = night.status === 'active' ? night.deadline : night.transitionAt;
  const seconds = targetTime === null || targetTime === undefined ? 0 : Math.max(0, Math.ceil((targetTime - (clientNow + serverOffset)) / 1000));
  const timerLabel = night.status === 'active' ? 'Time remaining'
    : night.status === 'starting' ? 'Game starting'
      : night.status === 'opening' ? 'Eyes-closed buffer'
        : night.status === 'announcing' ? 'Wake-up announcement'
          : night.status === 'confirming' ? 'Sleep announcement' : 'Inactive-role delay';
  const currentRole = roleForStep[night.step];
  const isActor = state.isAlive && state.myRole === currentRole;
  const previousTarget = state.settings.restrictConsecutiveTargets ? night.previousTargetId : undefined;
  return (
    <section className={panel + ' space-y-4'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-moss-muted">Night {night.number}</p>
          <h2 className="mt-1 text-2xl font-extrabold">{night.status === 'starting' ? 'Game starting' : night.status === 'opening' ? 'Night begins' : (roleLabels[night.step] ?? night.step) + ' phase'}</h2>
        </div>
        <div className="rounded-xl bg-paper px-4 py-2 text-center">
          <p className="text-2xl font-extrabold tabular-nums">{seconds}s</p>
          <p className="text-[11px] font-semibold text-moss-muted">{timerLabel}</p>
        </div>
      </div>
      {night.status === 'starting' && <p className="rounded-xl bg-paper p-3 text-sm">The game is starting. Get ready to close your eyes.</p>}
      {night.status === 'opening' && <p className="rounded-xl bg-paper p-3 text-sm">Everyone, close your eyes. The first role will be called shortly.</p>}
      {night.status === 'announcing' && <p className="rounded-xl bg-paper p-3 text-sm">The role's wake-up instruction is being announced. The action timer starts when this 3-second window ends.</p>}
      {night.status === 'confirming' && <p className="rounded-xl bg-paper p-3 text-sm font-semibold">The role has been told to go to sleep. Moving to the next role.</p>}
      {night.status === 'inactive' && <p className="rounded-xl bg-paper p-3 text-sm">This role has no living player. The game is moving through its inactive-role delay.</p>}
      {night.status === 'active' && isActor && night.step === 'MAFIA' && <>
        <p className="text-sm text-moss-muted">Discuss with the other Mafia players. Vote on your phone. You may change your vote until anyone finalizes a unique leader.</p>
        {night.mafiaTally && <div className="rounded-xl bg-paper p-3">
          <p className="mb-2 text-sm font-bold">Team vote tally</p>
          {night.mafiaTally.length ? night.mafiaTally.map(item => (
            <div key={item.targetId} className="flex justify-between gap-2 py-1 text-sm">
              <span>{state.players.find(player => player.id === item.targetId)?.name ?? 'Player'}</span>
              <strong>{item.count}</strong>
            </div>
          )) : <p className="text-sm text-moss-muted">No votes submitted.</p>}
        </div>}
        <TargetChoices state={state} excludedTarget={previousTarget} selectedTarget={night.myMafiaVote} label="Choose your Mafia vote" disabled={disabled || night.status !== 'active'} onChoose={targetId => send({ type: 'MAFIA_VOTE', targetId })}/>
        <button className={primary + ' w-full'} disabled={disabled || !night.canFinalizeKill} onClick={() => send({ type: 'FINALIZE_KILL' })}>Finalize Kill</button>
        {!night.canFinalizeKill && <p className="text-xs text-moss-muted">Finalization becomes available when one living player has the unique highest vote count. A tie keeps it disabled.</p>}
      </>}
      {night.status === 'active' && isActor && night.step !== 'MAFIA' && <>
        <p className="text-sm text-moss-muted">{night.step === 'WITCH' ? 'Choose one living player to spell. You cannot target yourself.' : night.step === 'DETECTIVE' ? 'Choose one living player to investigate. Your result is private.' : 'Choose one living player to protect. You may protect yourself.'}</p>
        <TargetChoices state={state} excludedTarget={previousTarget} selectedTarget={undefined} label="Choose a target" disabled={disabled || night.status !== 'active'} excludeSelf={night.step === 'WITCH'} onChoose={targetId => send({ type: 'NIGHT_ACTION', targetId })}/>
      </>}
      {night.status === 'active' && !isActor && <p className="rounded-xl bg-paper p-3 text-sm text-moss-muted">{state.isAlive ? 'Wait quietly while the active character takes their turn.' : 'You are eliminated and cannot take actions.'}</p>}
      {state.settings.restrictConsecutiveTargets && previousTarget && <p className="text-xs text-moss-muted">Your previous target is unavailable this night.</p>}
    </section>
  );
}

function TargetChoices({
  state,
  excludedTarget,
  selectedTarget,
  label,
  disabled,
  excludeSelf = false,
  onChoose,
}: {
  state: Snapshot;
  excludedTarget?: string;
  selectedTarget?: string;
  label: string;
  disabled: boolean;
  excludeSelf?: boolean;
  onChoose: (targetId: string) => void;
}) {
  const options = state.players.filter(player => player.alive && (!excludeSelf || player.id !== state.self));
  return (
    <div>
      <p className="mb-2 text-sm font-bold">{label}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {options.map(player => {
          const blocked = player.id === excludedTarget;
          return <button
            type="button"
            key={player.id}
            className={(selectedTarget === player.id ? 'border-moss bg-[#e3eedb]' : 'border-line bg-white') + ' rounded-xl border px-3 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-35'}
            disabled={disabled || blocked}
            onClick={() => onChoose(player.id)}
          >
            {player.name}{selectedTarget === player.id ? ' ✓' : ''}{blocked ? ' · previous target' : ''}
          </button>;
        })}
      </div>
    </div>
  );
}

function DiscussionPanel({ state, send, disabled }: { state: Snapshot; send: (command: Command) => void; disabled: boolean }) {
  const [clientNow, setClientNow] = useState(Date.now());
  const [serverOffset, setServerOffset] = useState(state.serverNow - Date.now());
  const [bomberTarget, setBomberTarget] = useState('');
  useEffect(() => setServerOffset(state.serverNow - Date.now()), [state.serverNow]);
  useEffect(() => {
    const timer = setInterval(() => setClientNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const discussion = state.discussion!;
  const seconds = Math.max(0, Math.ceil((discussion.warningDeadline - (clientNow + serverOffset)) / 1000));
  const alive = state.players.filter(player => player.alive);

  return (
    <section className={panel + ' space-y-4'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-moss-muted">Discussion</p>
          <h2 className="mt-1 text-2xl font-extrabold">Discuss and vote</h2>
        </div>
        <div className="rounded-xl bg-paper px-4 py-2 text-center">
          <p className="text-2xl font-extrabold tabular-nums">{discussion.warningSent ? 'Done' : seconds + 's'}</p>
          <p className="text-[11px] font-semibold text-moss-muted">{discussion.warningSent ? 'Warning announced' : 'Warning timer'}</p>
        </div>
      </div>
      <p className="text-sm text-moss-muted">Voting is open now. You may change your vote or abstain at any time until the host proceeds. Your ballot is private in this initial version.</p>
      {state.isAlive && <div className="space-y-3">
        <p className="text-sm font-bold">Vote to eliminate</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {alive.map(player => (
            <button type="button" key={player.id} disabled={disabled} onClick={() => send({ type: 'DISCUSSION_VOTE', targetId: player.id })}
              className={(discussion.myVote === player.id ? 'border-moss bg-[#e3eedb]' : 'border-line bg-white') + ' rounded-xl border px-3 py-3 text-sm font-bold disabled:opacity-40'}>
              {player.name}{discussion.myVote === player.id ? ' ✓' : ''}
            </button>
          ))}
        </div>
        <button className={secondary + ' w-full'} disabled={disabled || !discussion.myVote} onClick={() => send({ type: 'DISCUSSION_VOTE', targetId: null })}>Abstain / remove vote</button>
      </div>}
      {state.canDetonate && <>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h3 className="font-extrabold text-amber-950">Suicide Bomber ability</h3>
          <p className="mt-1 text-sm text-amber-900">Choose any other living player. Announce aloud to the group that you are taking someone with you, revealing yourself as the Bomber, then confirm below. The app will not speak the detonation.</p>
          <select className={field + ' mt-3'} value={bomberTarget} disabled={disabled} onChange={event => setBomberTarget(event.target.value)}>
            <option value="">Choose a target</option>
            {alive.filter(player => player.id !== state.self).map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
          </select>
          <button className="mt-3 w-full rounded-xl bg-amber-800 px-4 py-3 font-bold text-white disabled:opacity-40" disabled={disabled || !bomberTarget} onClick={() => {
            if (window.confirm('This eliminates you and ' + (state.players.find(player => player.id === bomberTarget)?.name ?? 'the selected player') + '. Have you announced yourself to the group?')) {
              send({ type: 'DETONATE', targetId: bomberTarget });
              setBomberTarget('');
            }
          }}>Confirm detonation</button>
        </div>
      </>}
      {state.myRole === 'SUICIDE_BOMBER' && !state.canDetonate && <p className="text-xs text-moss-muted">The Bomber ability has already been used or is unavailable.</p>}
      {state.isHost && <div className="border-t border-line pt-4">
        <button className={primary + ' w-full'} disabled={disabled || !state.canProceed} onClick={() => send({ type: 'PROCEED' })}>Proceed to next round</button>
        <p className="mt-2 text-xs text-moss-muted">This closes voting and resolves the round. Eliminating a player requires strictly more than half of all living players.</p>
      </div>}
      {!state.isHost && <p className="text-sm font-semibold text-moss-muted">Waiting for the host to close discussion.</p>}
    </section>
  );
}

function PlayerList({ state }: { state: Snapshot }) {
  return (
    <section className={panel}>
      <h2 className="text-lg font-extrabold">Players</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {state.players.map(player => (
          <li key={player.id} className="flex items-center justify-between gap-3 rounded-xl bg-paper px-3 py-2">
            <span className={'min-w-0 truncate text-sm font-semibold ' + (!player.alive ? 'text-moss-muted line-through' : '')}>
              {player.name}{player.id === state.self ? ' (you)' : ''}
            </span>
            <span className="shrink-0 text-right text-xs text-moss-muted">
              {!player.online ? 'Absent' : player.alive ? 'Alive' : 'Eliminated'}
              {player.role ? ' · ' + roleLabels[player.role] : ''}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GameOver({ state, send, disabled }: { state: Snapshot; send: (command: Command) => void; disabled: boolean }) {
  return (
    <section className={panel + ' space-y-5'}>
      <div className="text-center">
        <p className="text-xs font-bold uppercase tracking-wide text-moss-muted">Game over</p>
        <h2 className="mt-2 text-4xl font-extrabold">{state.winner === 'TOWN' ? 'Town wins!' : 'Mafia wins!'}</h2>
        <p className="mt-2 text-sm text-moss-muted">Characters from the completed game are revealed. Anyone joining now receives a character in the next game.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {state.players.map(player => (
          <div key={player.id} className="flex items-center justify-between gap-2 rounded-xl bg-paper px-4 py-3">
            <span className="font-semibold">{player.name}</span>
            <strong className="text-sm">{player.role ? roleLabels[player.role] : 'Next game'}</strong>
          </div>
        ))}
      </div>
      {state.isHost ? <button className={primary + ' w-full'} disabled={disabled} onClick={() => send({ type: 'REMATCH' })}>Start rematch</button> :
        <p className="text-center text-sm text-moss-muted">Waiting for the host to start a rematch.</p>}
    </section>
  );
}
