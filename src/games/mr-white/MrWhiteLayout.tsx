import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import type { Confirmation } from '../../components/ConfirmDialog';
import { PageShell } from '../../components/PageShell';
import { useGameNavigationGuard } from '../../hooks/useGameNavigationGuard';
import { getStorage, loadGame, loadProfile, loadWordHistory, rememberSetup, saveGame, saveProfile, saveWordHistory } from '../../lib/storage';
import type { Profile } from '../../lib/storage';
import { choosePair, createGame, eliminate, endGame, hideAndPass, judgeGuess, nextRound, nextSpeaker, revealWord } from './engine';
import { isMrWhitePlay, MR_WHITE } from './paths';
import type { GameSession, GameSetup } from './types';

export interface MrWhiteContext {
  profile: Profile;
  game: GameSession | null;
  wordVisible: boolean;
  exitToHome: boolean;
  onStart: (setup: GameSetup) => void;
  onReveal: () => void;
  onPass: () => void;
  onNextSpeaker: () => void;
  onEliminate: (id: string) => void;
  onNextRound: () => void;
  onJudgeGuess: (correct: boolean) => void;
  onPlayAgain: () => void;
  onHome: () => void;
}

export function MrWhiteLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [local] = useState(() => getStorage('local'));
  const [historyStorage] = useState(() => getStorage('session'));
  const [profile, setProfile] = useState(() => loadProfile(local));
  const [game, setGame] = useState(() => loadGame(local));
  const [exitToHome, setExitToHome] = useState(false);
  const gameRef = useRef(game);
  const [history, setHistory] = useState(() => loadWordHistory(historyStorage));
  // Deliberately ephemeral: a reload cannot expose a previously revealed word.
  const [visiblePlayerId, setVisiblePlayerId] = useState<string | null>(null);
  const [storageOkay, setStorageOkay] = useState(Boolean(local));
  const [confirmation, setConfirmationState] = useState<Confirmation | null>(null);
  const confirmationRef = useRef<Confirmation | null>(null);
  const resumeRequested = useRef(false);

  function setConfirmation(next: Confirmation | null) {
    confirmationRef.current = next;
    setConfirmationState(next);
  }

  function updateGame(next: GameSession) {
    setStorageOkay(saveGame(local, next));
    const phaseChanged = gameRef.current?.phase !== next.phase;
    gameRef.current = next;
    setGame(next);
    if (phaseChanged) window.scrollTo(0, 0);
  }

  function home() {
    void navigate('/');
  }

  function start(setup: GameSetup, replace = false) {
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
    gameRef.current = next;
    setGame(next);
    setExitToHome(false);
    setVisiblePlayerId(null);
    void navigate(MR_WHITE.play, { replace });
  }

  function reveal() {
    if (!game || game.phase !== 'handoff') return;
    const next = revealWord(game);
    // Persist the consumed reveal before displaying it.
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

  function requestEndGame(returnHome = false) {
    const current = gameRef.current;
    if (!current || current.phase === 'finished') return;
    setConfirmation({
      title: 'End this game?',
      description: returnHome
        ? 'This will immediately end the game and return you to All games. No winner will be declared.'
        : 'This will immediately end the game and reveal all players’ roles and words. No winner will be declared.',
      confirmLabel: 'End game',
      onConfirm: () => {
        setVisiblePlayerId(null);
        setExitToHome(returnHome);
        updateGame(endGame(current));
      },
    });
  }

  useGameNavigationGuard({
    isGameActive: () => Boolean(gameRef.current && gameRef.current.phase !== 'finished'),
    isPlayRoute: isMrWhitePlay,
    isDialogOpen: () => confirmationRef.current !== null,
    onConfirmExit: destination => requestEndGame(destination === '/'),
    onDismissDialog: () => setConfirmation(null),
  });

  useEffect(() => {
    if (location.pathname !== MR_WHITE.setup) {
      resumeRequested.current = false;
      return;
    }
    if (location.state?.resumeGame === true) {
      if (!resumeRequested.current) {
        // Clear the one-time intent on this history entry; Back from results
        // must reopen setup rather than immediately resume the old session.
        resumeRequested.current = true;
        void navigate(MR_WHITE.setup, { replace: true, state: { fromHomepage: true } });
      }
      return;
    }
    if (resumeRequested.current) {
      resumeRequested.current = false;
      const current = gameRef.current;
      if (current && current.phase !== 'finished') void navigate(MR_WHITE.play);
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!isMrWhitePlay(location.pathname)) setVisiblePlayerId(null);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const playing = isMrWhitePlay(location.pathname) && Boolean(game && game.phase !== 'finished');
  const context: MrWhiteContext = {
    profile, game, exitToHome,
    wordVisible: Boolean(game && game.phase === 'revealed' && game.players[game.revealIndex].id === visiblePlayerId),
    onStart: requestStart,
    onReveal: reveal,
    onPass: pass,
    onNextSpeaker: () => { if (game) updateGame(nextSpeaker(game)); },
    onEliminate: requestElimination,
    onNextRound: () => { if (game) updateGame(nextRound(game)); },
    onJudgeGuess: requestJudgeGuess,
    onPlayAgain: () => { if (game?.phase === 'finished') start(game.setup, true); },
    onHome: home,
  };

  return (
    <PageShell storageOkay={storageOkay} onEndGame={playing ? () => requestEndGame() : undefined}>
      <Outlet context={context} />
      {confirmation && <ConfirmDialog confirmation={confirmation} onDismiss={() => setConfirmation(null)} />}
    </PageShell>
  );
}
