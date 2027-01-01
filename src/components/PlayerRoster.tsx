import { useState } from 'react';
import type { FormEvent } from 'react';

interface Props {
  players: string[];
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
  persisted: boolean;
}

export function PlayerRoster({ players, onAdd, onRemove, persisted }: Props) {
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = name.trim();
    if (!value) return setMessage('Enter a player name.');
    if (players.some((player) => player.toLowerCase() === value.toLowerCase())) {
      return setMessage('That player is already in the group.');
    }
    onAdd(value);
    setName('');
    setMessage('');
  }

  return (
    <aside className="rounded-3xl border border-line bg-white p-6" aria-labelledby="roster-title">
      <div className="mb-5 flex items-center justify-between gap-2">
        <h2 id="roster-title" className="text-xl font-bold tracking-tight">Your group</h2>
        <span className="rounded-full bg-paper px-3 py-1 text-xs font-semibold text-moss" aria-label={`${players.length} players`}>{players.length} players</span>
      </div>
      <form onSubmit={submit}>
        <label htmlFor="player-name" className="mb-2 block text-sm font-semibold">Player name</label>
        <div className="flex gap-2">
          <input
            id="player-name"
            maxLength={40}
            value={name}
            onChange={(event) => { setName(event.target.value); setMessage(''); }}
            placeholder="Add someone"
            autoComplete="off"
            required
            className="min-w-0 flex-1 rounded-xl border border-line px-3 py-3 text-sm"
          />
          <button className="rounded-xl bg-moss px-4 text-sm font-semibold text-white hover:bg-ink">Add</button>
        </div>
      </form>
      {message && <p className="mt-2 text-sm text-red-700" role="alert">{message}</p>}
      {players.length ? (
        <ul className="mt-4 max-h-80 divide-y divide-line overflow-y-auto">
          {players.map((player, i) => (
            <li key={player} className="flex items-center gap-3 py-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e3eedb] text-xs font-bold text-moss">{i + 1}</span>
              <span className="min-w-0 flex-1 break-words text-sm font-medium">{player}</span>
              <button
                type="button"
                aria-label={`Remove ${player}`}
                onClick={() => onRemove(player)}
                className="rounded-md px-2 py-1 text-xs text-moss-muted hover:bg-paper hover:text-ink"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 rounded-xl bg-paper p-4 text-sm text-moss-muted">Add everyone who is joining the party.</p>
      )}
      <p className="mt-4 text-xs leading-relaxed text-moss-muted" role="status">
        {persisted ? 'Your group and rules are saved in this browser.' : 'Browser storage is unavailable. Changes will be lost on refresh.'}
      </p>
    </aside>
  );
}
