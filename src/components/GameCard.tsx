import type { GameDefinition } from '../games/types';

const themeClasses = {
  sage: 'bg-[#e3eedb] border-[#cbd8c6]',
  peach: 'bg-[#f6e0c6] border-[#e4caaa]',
};

export function GameCard({ game, onSelect }: { game: GameDefinition; onSelect: () => void }) {
  return (
    <article className={`flex min-h-60 flex-col rounded-3xl border p-6 sm:p-7 ${themeClasses[game.theme]}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-moss">
        <span>{game.category}</span>
        <span>{game.players}</span>
      </div>
      <h3 className="mt-6 text-3xl font-extrabold tracking-tight">{game.title}</h3>
      <p className="mt-2 mb-6 text-sm leading-relaxed text-moss">{game.description}</p>
      <button
        type="button"
        onClick={onSelect}
        className="mt-auto self-start rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-moss"
      >
        House rules <span aria-hidden="true">↗</span>
      </button>
    </article>
  );
}
