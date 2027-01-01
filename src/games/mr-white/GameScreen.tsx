import { useState } from 'react';
import type { GameSession, Player, WinningSide } from './types';
import { wordFor } from './engine';

const button = 'w-full rounded-2xl bg-moss px-5 py-4 text-center font-bold text-white transition-colors hover:bg-ink';
const lightButton = 'w-full rounded-2xl bg-white px-5 py-4 text-center font-bold text-ink transition-colors hover:bg-[#e3eedb]';
const secondary = 'w-full rounded-2xl border border-line bg-white px-5 py-3 text-center font-semibold text-moss hover:bg-paper';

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
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-moss">
        <span>Secret distribution</span>
        <span>{game.revealIndex + 1} / {game.players.length}</span>
      </div>
      <div className="mb-5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full bg-moss transition-all" style={{ width: progress + '%' }} />
      </div>
      <section className="flex min-h-[min(530px,68dvh)] flex-col items-center justify-between gap-8 rounded-[2rem] bg-ink p-6 text-center text-white sm:p-10">
        <div className="w-full pt-2 text-sm font-semibold text-white/65">
          {revealed ? 'Private reveal' : 'Pass the phone to'}
        </div>
        <div className="w-full break-words">
          {!revealed && (
            <>
              <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{player.name}</h1>
              <p className="mx-auto mt-4 max-w-xs text-sm leading-relaxed text-white/75">Only you should see this screen. Tap once when you're ready.</p>
            </>
          )}
          {revealed && wordVisible && (
            <>
              <p className="mb-4 text-sm font-semibold text-white/65">{player.name}</p>
              <p className="mb-3 text-sm text-white/80">{word ? 'Your word' : 'Your role'}</p>
              <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{word ?? 'Mr. White'}</h1>
              <p className="mx-auto mt-4 max-w-xs text-sm leading-relaxed text-white/75">{word ? 'Remember your word. You cannot reveal it again.' : 'You have no word. Listen to the others and blend in.'}</p>
            </>
          )}
          {revealed && !wordVisible && (
            <>
              <h1 className="text-3xl font-extrabold tracking-tight">Word already revealed</h1>
              <p className="mt-4 text-sm leading-relaxed text-white/75">For privacy, this reveal cannot be opened again. Continue to the next step.</p>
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
      <div className="mb-5 flex items-center justify-between text-sm font-semibold text-moss">
        <span>Round {game.round}</span><span>{game.speakerIndex + 1} / {game.speakingOrder.length}</span>
      </div>
      <div className="mb-5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full bg-moss transition-all" style={{ width: (game.speakerIndex + 1) / game.speakingOrder.length * 100 + '%' }} />
      </div>
      <div className="flex min-h-[min(480px,62dvh)] flex-col justify-between gap-10 rounded-[2rem] border border-[#cbd8c6] bg-[#e3eedb] p-7 text-center sm:p-10">
        <p className="text-sm font-semibold text-moss">Your turn to speak</p>
        <div>
          <h1 className="break-words text-5xl font-extrabold tracking-tight sm:text-6xl">{speaker.name}</h1>
          <p className="mt-5 text-base text-moss">Say one word aloud.</p>
        </div>
        <button className={button} onClick={onNextSpeaker}>{last ? 'Start discussion' : 'Next speaker'}</button>
      </div>
    </section>
  );
}

function Discussion({ game, onEliminate, onNextRound }: Pick<Props, 'game' | 'onEliminate' | 'onNextRound'>) {
  const [pending, setPending] = useState<Player | null>(null);
  const living = game.players.filter(player => !player.eliminated);
  const eliminated = game.players.filter(player => player.eliminated);
  return (
    <section className="mx-auto max-w-xl">
      <p className="text-sm font-semibold text-moss">Round {game.round}</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Discussion</h1>
      <p className="mt-3 text-sm leading-relaxed text-moss-muted">Discuss the clues and vote in person. Eliminate the chosen player, or begin the next speaking round.</p>
      <div className="mt-6 rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Still playing</h2><span className="text-sm font-semibold text-moss-muted">{living.length} left</span>
        </div>
        <ul className="divide-y divide-line">
          {living.map(player => (
            <li key={player.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1 break-words font-semibold">{player.name}</span>
              <button type="button" onClick={() => setPending(player)} aria-label={'Eliminate ' + player.name} className="rounded-xl border border-[#e4caaa] bg-[#fbeddc] px-3 py-2 text-sm font-semibold text-[#7f3a28] hover:bg-[#f6e0c6]">Eliminate</button>
            </li>
          ))}
        </ul>
        {eliminated.length > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <h3 className="text-sm font-bold text-moss-muted">Eliminated</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {eliminated.map(player => <li key={player.id} className="max-w-full break-words rounded-full bg-paper px-3 py-1 text-xs text-moss-muted line-through">{player.name}</li>)}
            </ul>
          </div>
        )}
      </div>
      {pending && (
        <section aria-labelledby="confirm-elimination" className="mt-4 rounded-2xl border border-[#e4caaa] bg-[#fbeddc] p-5">
          <h2 id="confirm-elimination" className="break-words font-bold">Eliminate {pending.name}?</h2>
          <p className="mt-1 text-sm text-moss-muted">Confirm the result of the group's vote.</p>
          <div className="mt-4 flex gap-2">
            <button type="button" className="flex-1 rounded-xl bg-[#8b3d29] px-4 py-3 text-sm font-bold text-white" onClick={() => { onEliminate(pending.id); setPending(null); }}>Confirm elimination</button>
            <button type="button" className="rounded-xl border border-line bg-white px-4 py-3 text-sm font-bold" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </section>
      )}
      <button className={`mt-5 ${button}`} onClick={onNextRound} disabled={Boolean(pending)}>Start round {game.round + 1}</button>
    </section>
  );
}

function WhiteGuess({ game, onJudgeGuess }: Pick<Props, 'game' | 'onJudgeGuess'>) {
  const player = game.players.find(candidate => candidate.id === game.guesserId);
  return (
    <section className="mx-auto max-w-lg rounded-[2rem] bg-ink p-7 text-center text-white sm:p-10">
      <p className="text-sm font-semibold text-white/70">Mr. White eliminated</p>
      <h1 className="mt-6 break-words text-4xl font-extrabold tracking-tight">{player?.name}</h1>
      <p className="mt-4 text-lg font-semibold">One chance to guess!</p>
      <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-white/75">Say the Civilians' secret word aloud. The group decides whether the guess is correct.</p>
      <div className="mt-9 space-y-3">
        <button className={lightButton} onClick={() => onJudgeGuess(true)}>Correct guess — Mr. White wins</button>
        <button className="w-full rounded-2xl border border-white/30 px-5 py-4 font-semibold hover:bg-white/10" onClick={() => onJudgeGuess(false)}>Incorrect guess</button>
      </div>
    </section>
  );
}

const labels = {
  civilian: 'Civilian', undercover: 'Undercover', white: 'Mr. White',
} as const;

const winLabels: Record<WinningSide, string> = {
  civilians: 'Civilians win!', undercover: 'Undercover wins!', white: 'Mr. White wins!', opposition: 'Opposition wins!',
};

function Results({ game, onPlayAgain, onHome }: Pick<Props, 'game' | 'onPlayAgain' | 'onHome'>) {
  const result = game.result;
  if (!result) return null;
  const guesser = game.players.find(player => player.id === result.guesserId);
  return (
    <section className="mx-auto max-w-xl">
      <div className="rounded-[2rem] border border-[#cbd8c6] bg-[#e3eedb] p-6 text-center sm:p-9">
        <p className="text-sm font-semibold text-moss">Game over</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-tight">{winLabels[result.side]}</h1>
        <p className="mt-3 text-sm leading-relaxed text-moss">
          {result.reason === 'correct-guess' ? `${guesser?.name ?? 'Mr. White'} guessed the Civilian word.` :
            result.reason === 'eliminations' ? 'All opposing roles have been eliminated.' :
            'The remaining opposing players reached parity with the Civilians.'}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="min-w-0 rounded-2xl bg-white/70 p-3">
            <p className="text-xs font-semibold text-moss-muted">Civilian word</p>
            <p className="mt-1 break-words text-lg font-extrabold">{game.civilianWord}</p>
          </div>
          <div className="min-w-0 rounded-2xl bg-white/70 p-3">
            <p className="text-xs font-semibold text-moss-muted">Undercover word</p>
            <p className="mt-1 break-words text-lg font-extrabold">{game.undercoverWord}</p>
          </div>
        </div>
      </div>
      <div className="mt-5 rounded-3xl border border-line bg-white p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-bold">Role reveal</h2>
        <ul className="divide-y divide-line">
          {game.players.map(player => (
            <li key={player.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="break-words font-semibold">{player.name}</p>
                <p className="break-words text-xs text-moss-muted">{wordFor(game, player) ?? 'No word'}{player.eliminated ? ' · Eliminated' : ''}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${player.role === 'civilian' ? 'bg-[#e3eedb]' : player.role === 'undercover' ? 'bg-[#f6e0c6]' : 'bg-ink text-white'}`}>{labels[player.role]}</span>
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
