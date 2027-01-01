import { useState } from 'react';
import type { FormEvent } from 'react';
import type { GameDefinition } from '../games/types';

export function RulesEditor({ game, rules, onSave, onClose }: {
  game: GameDefinition;
  rules: string;
  onSave: (value: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(rules);
  const [error, setError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim()) return setError('Write at least one rule before saving.');
    onSave(draft.trim());
  }

  return (
    <section className="scroll-mt-6 rounded-3xl border border-line bg-white p-6 sm:p-8" aria-labelledby="rules-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold text-moss-muted">{game.category}</p>
          <h2 id="rules-title" className="text-2xl font-bold tracking-tight">{game.title} house rules</h2>
        </div>
        <button type="button" onClick={onClose} className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-paper">Close</button>
      </div>
      <form className="mt-5" onSubmit={submit}>
        <label htmlFor="rules" className="mb-2 block text-sm font-semibold">Rules for your group</label>
        <textarea id="rules" autoFocus rows={6} required value={draft} onChange={(event) => { setDraft(event.target.value); setError(''); }} className="w-full resize-y rounded-xl border border-line p-4 text-sm leading-relaxed" />
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="rounded-xl bg-moss px-4 py-3 text-sm font-semibold text-white hover:bg-ink">Save rules</button>
          <button type="button" onClick={() => { setDraft(game.defaultRules); setError(''); }} className="rounded-xl border border-line px-4 py-3 text-sm font-semibold hover:bg-paper">Restore draft</button>
        </div>
      </form>
    </section>
  );
}
