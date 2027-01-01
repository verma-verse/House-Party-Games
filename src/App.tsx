import { useState } from 'react';
import { games } from './games/registry';
import type { GameDefinition } from './games/types';
import { GameCard } from './components/GameCard';
import { PlayerRoster } from './components/PlayerRoster';
import { RulesEditor } from './components/RulesEditor';
import { usePartyState } from './lib/usePartyState';

export default function App() {
  const { state, setState, persisted } = usePartyState();
  const [selected, setSelected] = useState<GameDefinition | null>(null);
  const [notice, setNotice] = useState('');

  function selectGame(game: GameDefinition) {
    setSelected(game);
    setNotice('');
    requestAnimationFrame(() => document.getElementById('rule-editor')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 border-b border-line px-5 py-5 sm:px-8">
        <a href="./" className="text-2xl font-extrabold tracking-tighter">houseparty<span className="text-coral">.</span></a>
        <span className="text-xs text-moss-muted">On this device only</span>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-12 sm:px-8">
        <section className="py-10 sm:py-16">
          <h1 className="max-w-3xl text-5xl font-extrabold leading-[0.98] tracking-[-0.065em] sm:text-7xl">
            Good company.<br />Better games.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-moss-muted sm:text-lg">Set up your group, choose a game and keep your own house rules.</p>
        </section>
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
          <section aria-labelledby="games-title">
            <h2 id="games-title" className="mb-4 text-xl font-bold tracking-tight">Pick a game</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {games.map((game) => <GameCard key={game.id} game={game} onSelect={() => selectGame(game)} />)}
            </div>
            <p className="mt-3 text-sm text-moss-muted">Starter rule editor — playable game sessions are planned next.</p>
          </section>
          <PlayerRoster
            players={state.players}
            persisted={persisted}
            onAdd={(name) => setState((previous) => ({ ...previous, players: [...previous.players, name] }))}
            onRemove={(name) => setState((previous) => ({ ...previous, players: previous.players.filter((player) => player !== name) }))}
          />
        </div>
        {notice && <p className="mt-6 rounded-xl border border-line bg-white px-4 py-3 text-sm" role="status">{notice}</p>}
        {selected && (
          <div className="mt-6" id="rule-editor">
            <RulesEditor
              key={selected.id}
              game={selected}
              rules={state.rules[selected.id] ?? selected.defaultRules}
              onSave={(value) => {
                setState((previous) => ({ ...previous, rules: { ...previous.rules, [selected.id]: value } }));
                setNotice(`House rules updated for ${selected.title}.`);
                setSelected(null);
              }}
              onClose={() => setSelected(null)}
            />
          </div>
        )}
      </main>
    </div>
  );
}
