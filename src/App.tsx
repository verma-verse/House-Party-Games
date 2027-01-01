import { useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import type { Confirmation } from './components/ConfirmDialog';
import { GameScreen } from './games/mr-white/GameScreen';
import { SetupScreen } from './games/mr-white/SetupScreen';
import { choosePair, createGame, eliminate, endGame, hideAndPass, judgeGuess, nextRound, nextSpeaker, revealWord } from './games/mr-white/engine';
import type { GameSession, GameSetup } from './games/mr-white/types';
import { getStorage, loadGame, loadProfile, loadWordHistory, rememberSetup, saveGame, saveProfile, saveWordHistory } from './lib/storage';

type Page = 'home' | 'setup' | 'game';

export default function App() {
  const [local] = useState(() => getStorage('local'));
  const [historyStorage] = useState(() => getStorage('session'));
  const [profile, setProfile] = useState(() => loadProfile(local));
  const [game, setGame] = useState(() => loadGame(local));
  const [page, setPage] = useState<Page>(() => game ? 'game' : 'home');
  const [history, setHistory] = useState(() => loadWordHistory(historyStorage));
  // Deliberately ephemeral: a reload cannot expose a previously revealed word.
  const [visiblePlayerId, setVisiblePlayerId] = useState<string | null>(null);
  const [storageOkay, setStorageOkay] = useState(Boolean(local));
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  function updateGame(next: GameSession) {
    setStorageOkay(saveGame(local, next));
    setGame(next);
    if (game?.phase !== next.phase) window.scrollTo(0, 0);
  }

  function home() {
    setVisiblePlayerId(null);
    setPage('home');
    window.scrollTo(0, 0);
  }

  function start(setup: GameSetup) {
    const previous = game && !history.includes(game.pairId) ? [...history, game.pairId] : history;
    const selection = choosePair(setup, previous);
    const next = createGame(setup, selection.pair);
    const nextProfile = rememberSetup(profile, next.setup);
    setHistory(selection.seenPairIds);
    saveWordHistory(historyStorage, selection.seenPairIds);
    setProfile(nextProfile);
    const namesSaved = saveProfile(local, nextProfile);
    const gameSaved = saveGame(local, next);
    setStorageOkay(namesSaved && gameSaved);
    setGame(next);
    setVisiblePlayerId(null);
    setPage('game');
    window.scrollTo(0, 0);
  }

  function reveal() {
    if (!game || game.phase !== 'handoff') return;
    const next = revealWord(game);
    // Persist the consumed reveal before showing its secret on screen.
    updateGame(next);
    setVisiblePlayerId(game.players[game.revealIndex].id);
  }

  function pass() {
    if (!game) return;
    setVisiblePlayerId(null);
    updateGame(hideAndPass(game));
  }

  function requestStart(setup: GameSetup) {
    if (game && game.phase !== 'finished') {
      setConfirmation({
        title: 'Replace the current game?',
        description: 'Starting a new game will discard your saved game in progress.',
        confirmLabel: 'Start new game',
        onConfirm: () => start(setup),
      });
      return;
    }
    start(setup);
  }

  function requestElimination(id: string) {
    if (!game || game.phase !== 'discussion') return;
    const player = game.players.find(candidate => candidate.id === id && !candidate.eliminated);
    if (!player) return;
    setConfirmation({
      title: `Eliminate ${player.name}?`,
      description: 'Confirm the result of the group’s vote. This action cannot be undone.',
      confirmLabel: 'Confirm elimination',
      onConfirm: () => updateGame(eliminate(game, id)),
    });
  }

  function requestJudgeGuess(correct: boolean) {
    if (!game || game.phase !== 'guess') return;
    setConfirmation({
      title: correct ? 'Confirm correct guess?' : 'Confirm incorrect guess?',
      description: correct ? 'Mr. White will win the game immediately.' : 'Mr. White will lose their chance to guess.',
      confirmLabel: correct ? 'Confirm correct guess' : 'Confirm incorrect guess',
      onConfirm: () => updateGame(judgeGuess(game, correct)),
    });
  }

  function requestEndGame() {
    if (!game || game.phase === 'finished') return;
    setConfirmation({
      title: 'End this game?',
      description: 'This will immediately end the game and reveal all players’ roles and words. No winner will be declared.',
      confirmLabel: 'End game',
      onConfirm: () => {
        setVisiblePlayerId(null);
        updateGame(endGame(game));
      },
    });
  }

  function requestHome() {
    if (page === 'game' && game?.phase === 'revealed' && visiblePlayerId) {
      setConfirmation({
        title: 'Leave the revealed word?',
        description: 'Your game will stay saved, but this word will be hidden and cannot be viewed again.',
        confirmLabel: 'Back to games',
        onConfirm: home,
      });
      return;
    }
    home();
  }

  function showSetup() {
    setVisiblePlayerId(null);
    setPage('setup');
    window.scrollTo(0, 0);
  }

  const ongoing = game && game.phase !== 'finished';
  const playing = page === 'game' && ongoing;

  return (
    <div className="min-h-dvh">
      <header className={`mx-auto flex w-full max-w-6xl items-center justify-between gap-4 border-b border-line bg-paper px-5 py-5 sm:px-8 ${playing ? 'sticky top-0 z-30' : ''}`}>
        <button type="button" onClick={requestHome} className="text-2xl font-extrabold tracking-tighter">houseparty<span className="text-coral">.</span></button>
        {playing ? (
          <button type="button" onClick={requestEndGame} className="rounded-xl border border-[#ddbfb6] bg-white px-3 py-2 text-sm font-bold text-[#8b3d29] hover:bg-[#fbeddc]">End game</button>
        ) : (
          <span className="text-xs text-moss-muted">On this device only</span>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 pb-12 sm:px-8 sm:py-12">
        {!storageOkay && <p role="status" className="mx-auto mb-5 max-w-2xl rounded-xl border border-[#e4caaa] bg-[#fbeddc] p-3 text-sm text-[#7f3a28]">Browser storage is unavailable. Changes may be lost if you refresh.</p>}
        {page === 'home' && (
          <>
            <section className="pb-8 sm:pb-12">
              <h1 className="max-w-3xl text-5xl font-extrabold leading-[0.98] tracking-[-0.065em] sm:text-7xl">
                Good company.<br />Better games.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-moss-muted sm:text-lg">Pick a game, gather your friends and pass the phone.</p>
            </section>
            <section aria-labelledby="games-title">
              <h2 id="games-title" className="mb-4 text-xl font-bold tracking-tight">Party games</h2>
              <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <article className="flex min-h-64 flex-col rounded-3xl border border-[#cbd8c6] bg-[#e3eedb] p-6">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-moss">
                    <span>Social deduction</span><span>3–30 players</span>
                  </div>
                  <h3 className="mt-6 text-4xl font-extrabold tracking-tight">Mr. White</h3>
                  <p className="mb-6 mt-2 text-sm leading-relaxed text-moss">Find the odd clues. Give nothing away. Can you identify who is bluffing?</p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    {ongoing && <button type="button" onClick={() => { setVisiblePlayerId(null); setPage('game'); window.scrollTo(0, 0); }} className="rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white hover:bg-moss">Continue game</button>}
                    <button type="button" onClick={showSetup} className={ongoing ? 'rounded-xl border border-moss px-4 py-3 text-sm font-bold text-moss hover:bg-white/50' : 'rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white hover:bg-moss'}>{ongoing ? 'New game' : 'Play Mr. White'}</button>
                  </div>
                </article>
                {[1, 2].map(index => (
                  <article key={index} className="flex min-h-40 items-center justify-center rounded-3xl border border-dashed border-line bg-white/45 p-6 text-center lg:min-h-64">
                    <p className="text-lg font-bold tracking-tight text-moss-muted">More games coming soon</p>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
        {page === 'setup' && <SetupScreen profile={profile} onStart={requestStart} onBack={home} />}
        {page === 'game' && game && (
          <GameScreen
            game={game} wordVisible={game.phase === 'revealed' && game.players[game.revealIndex].id === visiblePlayerId}
            onReveal={reveal} onPass={pass}
            onNextSpeaker={() => updateGame(nextSpeaker(game))}
            onEliminate={requestElimination}
            onNextRound={() => updateGame(nextRound(game))}
            onJudgeGuess={requestJudgeGuess}
            onPlayAgain={() => start(game.setup)}
            onHome={home}
          />
        )}
      </main>
      {confirmation && <ConfirmDialog confirmation={confirmation} onDismiss={() => setConfirmation(null)} />}
    </div>
  );
}
