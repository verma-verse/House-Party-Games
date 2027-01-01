import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { PageShell } from '../components/PageShell';
import { CommunityFooter } from '../components/CommunityFooter';
import { MR_WHITE } from '../games/mr-white/paths';
import { getStorage, loadGame } from '../lib/storage';
import type { GameId } from '../lib/theme';

const games: { id: GameId; title: string; category: string; players: string; description: string; path: string }[] = [
  { id: 'mr-white', title: 'Mr. White', category: 'Social deduction', players: '3–30 players', description: 'Find the odd clues. Give nothing away. Can you identify who is bluffing?', path: MR_WHITE.setup },
  { id: 'mafia', title: 'Mafia', category: 'Social deduction', players: '5–30 players', description: 'Find the Mafia, use your secret abilities and survive the night. No human moderator needed.', path: '/mafia' },
  { id: 'fishbowl', title: 'Fishbowl', category: 'Multiplayer', players: '4–30 players', description: 'Describe, guess and act out secret cards with your team.', path: '/fishbowl' },
  { id: 'who-am-i', title: 'Who Am I?', category: 'Multiplayer', players: '2–30 players', description: 'Everyone knows your secret identity except you. Ask yes-or-no questions and guess first!', path: '/who-am-i' },
];

const primary = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-hover';
const secondary = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-game-line bg-surface px-4 py-2.5 text-sm font-bold text-ink hover:bg-selection';

function GameIcon({ gameId }: { gameId: GameId }) {
  return (
    <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-game-line bg-game-icon text-game-accent">
      <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="size-8">
        {gameId === 'mr-white' && <><path d="M3 13h26M9 13l3-8h8l3 8M5 20c3-4 7-4 11 0 4-4 8-4 11 0l-3 6h-5l-3-3-3 3H8z"/><path d="M10 21h2m8 0h2"/></>}
        {gameId === 'mafia' && <><path d="M25 23A12 12 0 0 1 11 6a12 12 0 1 0 14 17Z"/><path d="M23 4v8m-4-4h8M28 16v4m-2-2h4"/></>}
        {gameId === 'fishbowl' && <><path d="M10 6h12M11 6v3C-1 17 6 28 16 28S33 17 21 9V6M5 17h22"/><path d="m12 21 4-3v6l-4-3Zm4 0c2-3 5-3 7 0-2 3-5 3-7 0Z"/></>}
        {gameId === 'who-am-i' && <><rect x="6" y="4" width="20" height="24" rx="5"/><path d="M12 12a4 4 0 1 1 7 2.6c-2 1.4-3 2-3 4"/><path d="M16 23h.01"/></>}
      </svg>
    </span>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const [game] = useState(() => loadGame(getStorage('local')));
  const ongoing = game && game.phase !== 'finished';

  function resume() {
    // Let the mounted game layout open play after registering its guard.
    void navigate(MR_WHITE.setup, { state: { fromHomepage: true, resumeGame: true } });
  }

  return (
    <PageShell footer={<CommunityFooter />}>
      <section className="home-hero mb-9 flex items-center justify-between gap-8 py-6 sm:mb-12 sm:p-8 lg:p-10">
        <div className="min-w-0">
          <h1 className="text-[clamp(2.6rem,7vw,5rem)] font-extrabold leading-[1.04] tracking-[-0.065em]">
            Good company.<br /><span className="home-hero-accent">Better games.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-secondary sm:text-lg">Pick a game, gather your friends and get playing.</p>
        </div>
        <div aria-hidden="true" className="hidden shrink-0 grid-cols-2 gap-3 p-3 lg:grid">
          {games.map(({id}, i) => (
            <div key={id} data-game={id} className={'home-game-card rounded-2xl border-2 border-game-line bg-game p-3 ' + (i % 2 ? 'rotate-6 translate-y-2' : '-rotate-6')}>
              <GameIcon gameId={id} />
            </div>
          ))}
        </div>
      </section>
      <section aria-labelledby="games-title">
        <h2 id="games-title" className="mb-4 text-xl font-bold tracking-tight">Party games</h2>
        <div className="grid items-stretch gap-5 sm:grid-cols-2">
          {games.map(({id,title,category,players,description,path}) => {
            const canResume = id === 'mr-white' && ongoing;
            return (
              <article key={id} data-game={id} className="home-game-card flex min-h-60 flex-col rounded-3xl border-2 border-game-line bg-game p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <GameIcon gameId={id} />
                  <div className="text-right text-xs font-semibold text-secondary">
                    <p className="text-game-accent">{category}</p><p className="mt-1">{players}</p>
                  </div>
                </div>
                <h3 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h3>
                <p className="mb-6 mt-2 max-w-md text-sm leading-relaxed text-secondary">{description}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  {canResume && <button type="button" onClick={resume} className={primary}>Continue game</button>}
                  <Link to={path} state={id === 'mr-white' ? { fromHomepage: true } : undefined} className={canResume ? secondary : primary}>{canResume ? 'New game' : 'Play ' + title}</Link>
                  <Link to={'/how-to-play/' + id} className={secondary}>How to Play?</Link>
                </div>
              </article>
            );
          })}
        </div>
        <p className="mt-6 text-center text-sm font-semibold text-muted">More games coming soon!</p>
      </section>
    </PageShell>
  );
}
