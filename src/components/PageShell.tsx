import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { gameForPath } from '../lib/theme';
import { pageTitleForPath } from '../lib/branding';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

export function PageShell({ children, onEndGame, storageOkay = true, deviceLabel, footer }: {
  children: ReactNode;
  onEndGame?: () => void;
  storageOkay?: boolean;
  deviceLabel?: string;
  footer?: ReactNode;
}) {
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const game = gameForPath(pathname);
  useEffect(() => { document.title = pageTitleForPath(pathname); }, [pathname]);
  return (
    <div data-game={game} className="min-h-dvh">
      <header className={`mx-auto flex w-full max-w-6xl items-center justify-between gap-2 border-b border-line bg-paper px-4 py-3 sm:gap-4 sm:px-8 sm:py-4 ${onEndGame ? 'sticky top-0 z-30' : ''}`}>
        {isHome ? (
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-2xl font-extrabold tracking-tighter">
            <BrandMark />
            <span>houseparty<span className="text-brand">.</span></span>
          </Link>
        ) : (
          <Link to="/" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-bold text-ink hover:bg-selection">
            <BrandMark className="size-6" /> All games
          </Link>
        )}
        <div className="flex min-w-0 items-center justify-end gap-2 sm:gap-3">
          {onEndGame ? (
            <button type="button" onClick={onEndGame} className="min-h-11 shrink-0 rounded-xl border border-danger-line bg-surface px-3 py-2 text-sm font-bold text-danger hover:bg-danger-soft">End game</button>
          ) : deviceLabel ? (
            <span className="truncate text-xs text-muted">{deviceLabel}</span>
          ) : null}
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 pb-12 sm:px-8 sm:py-12">
        {!storageOkay && <p role="status" className="mx-auto mb-5 max-w-2xl rounded-xl border border-warning-line bg-warning-soft p-3 text-sm text-warning">Browser storage is unavailable. Changes may be lost if you refresh.</p>}
        {children}
      </main>
      {footer}
    </div>
  );
}
