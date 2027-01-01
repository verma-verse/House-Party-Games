import { useState } from 'react';
import type { FormEvent } from 'react';
import { PlayerNameInput } from '../../components/PlayerNameInput';
import type { Profile } from '../../lib/storage';
import { MAX_PLAYERS, MIN_PLAYERS, validateSetup } from './engine';
import { DIFFICULTIES } from './types';
import type { Difficulty, GameSetup } from './types';
import { categoriesFor } from './words';

function initialNames(profile: Profile): string[] {
  return profile.lastSetup?.names.length ? [...profile.lastSetup.names] :
    Array.from({ length: 5 }, (_, index) => profile.knownNames[index] ?? '');
}

function countOptions(max: number) {
  return Array.from({ length: max + 1 }, (_, count) => <option key={count} value={count}>{count}</option>);
}

const selectClass = 'w-full rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold';

export function SetupScreen({ profile, onStart, onBack }: {
  profile: Profile;
  onStart: (setup: GameSetup) => void;
  onBack: () => void;
}) {
  const [names, setNames] = useState(() => initialNames(profile));
  const [playerCount, setPlayerCount] = useState(names.length);
  const [undercoverCount, setUndercoverCount] = useState(profile.lastSetup?.undercoverCount ?? 1);
  const [whiteCount, setWhiteCount] = useState(profile.lastSetup?.whiteCount ?? 1);
  const [difficulty, setDifficulty] = useState<Difficulty>(profile.lastSetup?.difficulty ?? 'easy');
  const [category, setCategory] = useState(profile.lastSetup?.category ?? 'all');

  const selectedNames = names.slice(0, playerCount);
  const civilians = playerCount - undercoverCount - whiteCount;
  const opposing = undercoverCount + whiteCount;
  const roleIssue = opposing === 0 ? 'Add at least one Undercover or Mr. White.' :
    civilians <= opposing ? 'Undercover + Mr. White must be fewer than Civilians.' : '';
  const setup = { names: selectedNames, undercoverCount, whiteCount, difficulty, category };
  const issue = validateSetup(setup);

  function resize(count: number) {
    setPlayerCount(count);
    // Keep both controlled select values within the new player-count range.
    setUndercoverCount(previous => Math.min(previous, count));
    setWhiteCount(previous => Math.min(previous, count));
    setNames(previous => {
      const next = [...previous];
      const used = new Set(next.map(name => name.trim().toLowerCase()));
      while (next.length < count) {
        const candidate = profile.knownNames.find(name => !used.has(name.toLowerCase())) ?? '';
        next.push(candidate);
        used.add(candidate.toLowerCase());
      }
      return next;
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (issue) return;
    onStart(setup);
  }

  return (
    <section className="mx-auto w-full max-w-2xl">
      <button type="button" onClick={onBack} className="mb-5 text-sm font-semibold text-moss hover:underline">← All games</button>
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Set up Mr. White</h1>
      <form onSubmit={submit} className="mt-6 space-y-5">
        <div className="rounded-3xl border border-line bg-white p-5 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold tracking-tight">Players</h2>
            <label className="flex items-center gap-2 text-sm font-semibold text-moss">
              <span>Count</span>
              <select aria-label="Player count" value={playerCount} onChange={event => resize(Number(event.target.value))} className="rounded-xl border border-line bg-paper px-3 py-2 text-sm font-semibold">
                {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS).map(count => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {selectedNames.map((name, index) => (
              <PlayerNameInput key={index} index={index} value={name}
                previousNames={profile.knownNames}
                takenNames={selectedNames.filter((_, i) => i !== index)}
                onChange={value => setNames(previous => previous.map((old, i) => i === index ? value : old))}
              />
            ))}
          </div>
          <p className="mt-3 text-xs text-moss-muted">Previously used names are saved on this device and offered as suggestions.</p>
        </div>

        <div className="rounded-3xl border border-line bg-white p-5 sm:p-7">
          <h2 className="mb-4 text-xl font-bold tracking-tight">Roles</h2>
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <div className="rounded-2xl bg-[#e3eedb] p-3 sm:p-4">
              <span className="text-xs font-semibold text-moss">Civilians</span>
              <div className="mt-2 text-3xl font-extrabold tabular-nums">{Math.max(0, civilians)}</div>
              <span className="text-xs text-moss-muted">Automatic</span>
            </div>
            <label className="rounded-2xl bg-[#f6e0c6] p-3 sm:p-4">
              <span className="text-xs font-semibold text-moss">Undercover</span>
              <select aria-label="Undercover count" value={undercoverCount} onChange={event => setUndercoverCount(Number(event.target.value))} className="mt-2 w-full rounded-lg border border-[#e4caaa] bg-white/70 px-2 py-2 text-lg font-bold">
                {countOptions(playerCount)}
              </select>
            </label>
            <label className="rounded-2xl border border-line bg-paper p-3 sm:p-4">
              <span className="text-xs font-semibold text-moss">Mr. White</span>
              <select aria-label="Mr. White count" value={whiteCount} onChange={event => setWhiteCount(Number(event.target.value))} className="mt-2 w-full rounded-lg border border-line bg-white px-2 py-2 text-lg font-bold">
                {countOptions(playerCount)}
              </select>
            </label>
          </div>
          <p className={`mt-3 text-sm ${roleIssue ? 'font-medium text-red-700' : 'text-moss-muted'}`} role={roleIssue ? 'alert' : undefined}>
            {roleIssue || 'Each opposing role count can be zero, but there must be at least one opponent.'}
          </p>
        </div>

        <div className="rounded-3xl border border-line bg-white p-5 sm:p-7">
          <h2 className="mb-4 text-xl font-bold tracking-tight">Word bank</h2>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Difficulty</legend>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTIES.map(level => (
                <label key={level} className={`relative cursor-pointer rounded-xl border px-2 py-3 text-center text-sm font-bold capitalize focus-within:ring-2 focus-within:ring-coral focus-within:ring-offset-2 ${difficulty === level ? 'border-moss bg-[#e3eedb] text-ink' : 'border-line bg-white text-moss-muted'}`}>
                  <input className="absolute inset-0 h-full w-full cursor-pointer opacity-0" type="radio" name="difficulty" value={level} checked={difficulty === level} onChange={() => { setDifficulty(level); setCategory('all'); }} />
                  {level}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 block text-sm font-semibold" htmlFor="category">Category</label>
          <select id="category" value={category} onChange={event => setCategory(event.target.value)} className={`mt-2 ${selectClass}`}>
            <option value="all">Mixed categories</option>
            {categoriesFor(difficulty).map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>

        <div className="space-y-2">
          {issue && <p role="status" className="text-center text-sm text-moss-muted">{issue}</p>}
          <button type="submit" disabled={Boolean(issue)} className="w-full rounded-2xl bg-moss px-5 py-4 text-center font-bold text-white transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:bg-line disabled:text-moss-muted">Start game</button>
        </div>
      </form>
    </section>
  );
}
