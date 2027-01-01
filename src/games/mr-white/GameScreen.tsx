import type { GameSession, WinningSide } from './types';
import { wordFor } from './engine';

const button = 'w-full rounded-2xl bg-primary px-5 py-4 text-center font-bold text-on-primary transition-colors hover:bg-primary-hover';
const lightButton = 'w-full rounded-2xl bg-feature-action px-5 py-4 text-center font-bold text-on-feature-action transition-colors hover:bg-feature-action-hover';
const secondary = 'w-full rounded-2xl border border-line bg-surface px-5 py-3 text-center font-semibold text-secondary hover:bg-paper';

interface Props {
  game: GameSession;
  wordVisible: boolean;
  onReveal: () => void;
  onPass: () => void;
  onNextSpeaker: () => void;
  onEliminate: (id: string) => void;
  onNextRound: () => void;
  onJudgeGuess: (correct: boolean) => void;
  onPlayAgain: () => void;
  onHome: () => void;
}

function PrivateTurn({ game, wordVisible, onReveal, onPass }: Pick<Props, 'game' | 'wordVisible' | 'onReveal' | 'onPass'>) {
  const player = game.players[game.revealIndex];
  const revealed = game.phase === 'revealed';
  const progress = (game.revealIndex + (revealed ? 1 : 0)) / game.players.length * 100;
  // Do not compute/display the word until this player's one-time reveal.
  const word = revealed && wordVisible ? wordFor(game, player) : null;
  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-secondary">
        <span>Secret distribution</span>
        <span>{game.revealIndex + 1} / {game.players.length}</span>
      </div>
      <div className="mb-5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full bg-game-accent transition-all" style={{ width: progress + '%' }} />
      </div>
      <section className="flex min-h-[min(530px,68dvh)] flex-col items-center justify-between gap-8 rounded-[2rem] bg-feature p-6 text-center text-on-feature sm:p-10">
        <div className="w-full pt-2 text-sm font-semibold text-feature-muted">
          {revealed ? 'Private reveal' : 'Pass the phone to'}
        </div>
        <div className="w-full break-words">
          {!revealed && (
            <>
              <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{player.name}</h1>
              <p className="mx-auto mt-4 max-w-xs text-sm leading-relaxed text-feature-muted">Only you should see this screen. Tap once when you're ready.</p>
            </>
          )}
          {revealed && wordVisible && (
            <>
              <p className="mb-4 text-sm font-semibold text-feature-muted">{player.name}</p>
              <p className="mb-3 text-sm text-feature-muted">{word ? 'Your word' : 'Your role'}</p>
              <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{word ?? 'Mr. White'}</h1>
              <p className="mx-auto mt-4 max-w-xs text-sm leading-relaxed text-feature-muted">{word ? 'Remember your word. You cannot reveal it again.' : 'You have no word. Listen to the others and blend in.'}</p>
            </>
          )}
          {revealed && !wordVisible && (
            <>
              <h1 className="text-3xl font-extrabold tracking-tight">Word already revealed</h1>
              <p className="mt-4 text-sm leading-relaxed text-feature-muted">For privacy, this reveal cannot be opened again. Continue to the next step.</p>
            </>
          )}
        </div>
        <div className="w-full">
          {revealed ? <button className={lightButton} onClick={onPass}>{game.revealIndex + 1 === game.players.length ? 'Hide & start round 1' : 'Hide & pass'}</button> :
            <button className={lightButton} onClick={onReveal}>Reveal my word</button>}
        </div>
      </section>
    </div>
  );
}

function Speaking({ game, onNextSpeaker }: Pick<Props, 'game' | 'onNextSpeaker'>) {
  const speaker = game.players.find(player => player.id === game.speakingOrder[game.speakerIndex]);
  if (!speaker) return null;
  const last = game.speakerIndex + 1 === game.speakingOrder.length;
  return (
    <section className="mx-auto max-w-lg">
      <div className="mb-5 flex items-center justify-between text-sm font-semibold text-secondary">
        <span>Round {game.round}</span><span>{game.speakerIndex + 1} / {game.speakingOrder.length}</span>
      </div>
      <div className="mb-5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full bg-game-accent transition-all" style={{ width: (game.speakerIndex + 1) / game.speakingOrder.length * 100 + '%' }} />
      </div>
      <div className="flex min-h-[min(480px,62dvh)] flex-col justify-between gap-10 rounded-[2rem] border border-game-line bg-game game-panel p-7 text-center sm:p-10">
        <p className="text-sm font-semibold text-secondary">Your turn to speak</p>
        <div>
          <h1 className="break-words text-5xl font-extrabold tracking-tight sm:text-6xl">{speaker.name}</h1>
          <p className="mt-5 text-base text-secondary">Say one word aloud.</p>
        </div>
        <button className={button} onClick={onNextSpeaker}>{last ? 'Start discussion' : 'Next speaker'}</button>
      </div>
    </section>
  );
}

function Discussion({ game, onEliminate, onNextRound }: Pick<Props, 'game' | 'onEliminate' | 'onNextRound'>) {
  const living = game.players.filter(player => !player.eliminated);
  const eliminated = game.players.filter(player => player.eliminated);
  return (
    <section className="mx-auto max-w-xl">
      <p className="text-sm font-semibold text-secondary">Round {game.round}</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Discussion</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">Discuss the clues and vote in person. Eliminate the chosen player, or begin the next speaking round.</p>
      <div className="mt-6 rounded-3xl border border-game-line bg-surface game-panel p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Still playing</h2><span className="text-sm font-semibold text-muted">{living.length} left</span>
        </div>
        <ul className="divide-y divide-line">
          {living.map(player => (
            <li key={player.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1 break-words font-semibold">{player.name}</span>
              <button type="button" onClick={() => onEliminate(player.id)} aria-label={'Eliminate ' + player.name} className="rounded-xl border border-danger-line bg-danger-soft px-3 py-2 text-sm font-semibold text-danger hover:bg-selection">Eliminate</button>
            </li>
          ))}
        </ul>
        {eliminated.length > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <h3 className="text-sm font-bold text-muted">Eliminated</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {eliminated.map(player => <li key={player.id} className="max-w-full break-words rounded-full bg-paper px-3 py-1 text-xs text-muted line-through">{player.name}</li>)}
            </ul>
          </div>
        )}
      </div>
      <button className={`mt-5 ${button}`} onClick={onNextRound}>Start round {game.round + 1}</button>
    </section>
  );
}

function WhiteGuess({ game, onJudgeGuess }: Pick<Props, 'game' | 'onJudgeGuess'>) {
  const player = game.players.find(candidate => candidate.id === game.guesserId);
  return (
    <section className="mx-auto max-w-lg rounded-[2rem] bg-feature p-7 text-center text-on-feature sm:p-10">
      <p className="text-sm font-semibold text-feature-muted">Mr. White eliminated</p>
      <h1 className="mt-6 break-words text-4xl font-extrabold tracking-tight">{player?.name}</h1>
      <p className="mt-4 text-lg font-semibold">One chance to guess!</p>
      <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-feature-muted">Say the Civilians' secret word aloud. The group decides whether the guess is correct.</p>
      <div className="mt-9 space-y-3">
        <button className={lightButton} onClick={() => onJudgeGuess(true)}>Correct guess — Mr. White wins</button>
        <button className="w-full rounded-2xl border border-on-feature/40 px-5 py-4 font-semibold hover:bg-on-feature/10" onClick={() => onJudgeGuess(false)}>Incorrect guess</button>
      </div>
    </section>
  );
}

const labels = {
  civilian: 'Civilian', undercover: 'Undercover', white: 'Mr. White',
} as const;

const winLabels: Record<WinningSide | 'none', string> = {
  civilians: 'Civilians win!', undercover: 'Undercover wins!', white: 'Mr. White wins!', opposition: 'Opposition wins!', none: 'Game ended early',
};

function Results({ game, onPlayAgain, onHome }: Pick<Props, 'game' | 'onPlayAgain' | 'onHome'>) {
  const result = game.result;
  if (!result) return null;
  const guesser = game.players.find(player => player.id === result.guesserId);
  return (
    <section className="mx-auto max-w-xl">
      <div className="rounded-[2rem] border border-game-line bg-game game-panel p-6 text-center sm:p-9">
        <p className="text-sm font-semibold text-secondary">Game over</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-tight">{winLabels[result.side]}</h1>
        <p className="mt-3 text-sm leading-relaxed text-secondary">
          {result.reason === 'abandoned' ? 'The group ended the game. No winner was declared.' :
            result.reason === 'correct-guess' ? `${guesser?.name ?? 'Mr. White'} guessed the Civilian word.` :
            result.reason === 'eliminations' ? 'All opposing roles have been eliminated.' :
            'The remaining opposing players reached parity with the Civilians.'}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="min-w-0 rounded-2xl bg-surface/70 p-3">
            <p className="text-xs font-semibold text-muted">Civilian word</p>
            <p className="mt-1 break-words text-lg font-extrabold">{game.civilianWord}</p>
          </div>
          <div className="min-w-0 rounded-2xl bg-surface/70 p-3">
            <p className="text-xs font-semibold text-muted">Undercover word</p>
            <p className="mt-1 break-words text-lg font-extrabold">{game.undercoverWord}</p>
          </div>
        </div>
      </div>
      <div className="mt-5 rounded-3xl border border-game-line bg-surface game-panel p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-bold">Role reveal</h2>
        <ul className="divide-y divide-line">
          {game.players.map(player => (
            <li key={player.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="break-words font-semibold">{player.name}</p>
                <p className="break-words text-xs text-muted">{wordFor(game, player) ?? 'No word'}{player.eliminated ? ' · Eliminated' : ''}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${player.role === 'civilian' ? 'bg-success-soft text-success' : player.role === 'undercover' ? 'bg-warning-soft text-warning' : 'bg-feature text-on-feature'}`}>{labels[player.role]}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-5 grid gap-3">
        <button className={button} onClick={onPlayAgain}>Play again</button>
        <button className={secondary} onClick={onHome}>Back to games</button>
      </div>
    </section>
  );
}

export function GameScreen(props: Props) {
  switch (props.game.phase) {
    case 'handoff':
    case 'revealed':
      return <PrivateTurn {...props} />;
    case 'speaking':
      return <Speaking {...props} />;
    case 'discussion':
      return <Discussion {...props} />;
    case 'guess':
      return <WhiteGuess {...props} />;
    case 'finished':
      return <Results {...props} />;
  }
}
