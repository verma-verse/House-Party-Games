import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { PageShell } from '../components/PageShell';
import { MR_WHITE } from '../games/mr-white/paths';
import { getStorage, loadGame } from '../lib/storage';

export function HomePage() {
  const navigate = useNavigate();
  const [game] = useState(() => loadGame(getStorage('local')));
  const ongoing = game && game.phase !== 'finished';

  function resume() {
    // Let the mounted game layout open play after registering its guard.
    void navigate(MR_WHITE.setup, { state: { fromHomepage: true, resumeGame: true } });
  }

  return (
    <PageShell>
      <section className="pb-8 sm:pb-12">
        <h1 className="max-w-3xl text-5xl font-extrabold leading-[0.98] tracking-[-0.065em] sm:text-7xl">
          Good company.<br />Better games.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-moss-muted sm:text-lg">Pick a game, gather your friends and get playing.</p>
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
              {ongoing && <button type="button" onClick={resume} className="rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white hover:bg-moss">Continue game</button>}
              <Link to={MR_WHITE.setup} state={{ fromHomepage: true }} className={ongoing ? 'rounded-xl border border-moss px-4 py-3 text-sm font-bold text-moss hover:bg-white/50' : 'rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white hover:bg-moss'}>{ongoing ? 'New game' : 'Play Mr. White'}</Link>
            </div>
          </article>
          <article className="flex min-h-64 flex-col rounded-3xl border border-[#c5d6eb] bg-[#e4edf8] p-6">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#31547b]"><span>Multiplayer</span><span>4–30 players</span></div>
            <h3 className="mt-6 text-4xl font-extrabold tracking-tight">Fishbowl</h3>
            <p className="mb-6 mt-2 text-sm leading-relaxed text-[#31547b]">Describe, guess and act out secret cards with your team.</p>
            <Link to="/fishbowl" className="mt-auto self-start rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white hover:bg-moss">Play Fishbowl</Link>
          </article>
          {[1].map(index => (
            <article key={index} className="flex min-h-40 items-center justify-center rounded-3xl border border-dashed border-line bg-white/45 p-6 text-center lg:min-h-64">
              <p className="text-lg font-bold tracking-tight text-moss-muted">More games coming soon</p>
            </article>
          ))}
        </div>
      </section>
    </PageShell>
  );
}
