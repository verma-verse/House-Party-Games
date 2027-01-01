import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

export function PageShell({ children, onEndGame, storageOkay = true, deviceLabel, footer }: {
  children: ReactNode;
  onEndGame?: () => void;
  storageOkay?: boolean;
  deviceLabel?: string;
  footer?: ReactNode;
}) {
  const isHome = useLocation().pathname === '/';
  return (
    <div className="min-h-dvh">
      <header className={`mx-auto flex w-full max-w-6xl items-center justify-between gap-4 border-b border-line bg-paper px-5 py-5 sm:px-8 ${onEndGame ? 'sticky top-0 z-30' : ''}`}>
        {isHome ? (
          <Link to="/" className="text-2xl font-extrabold tracking-tighter">houseparty<span className="text-coral">.</span></Link>
        ) : (
          <Link to="/" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm font-bold text-moss hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss">
            <span aria-hidden="true" className="text-lg leading-none">←</span> All games
          </Link>
        )}
        {onEndGame ? (
          <button type="button" onClick={onEndGame} className="rounded-xl border border-[#ddbfb6] bg-white px-3 py-2 text-sm font-bold text-[#8b3d29] hover:bg-[#fbeddc]">End game</button>
        ) : deviceLabel ? (
          <span className="text-xs text-moss-muted">{deviceLabel}</span>
        ) : null}
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 pb-12 sm:px-8 sm:py-12">
        {!storageOkay && <p role="status" className="mx-auto mb-5 max-w-2xl rounded-xl border border-[#e4caaa] bg-[#fbeddc] p-3 text-sm text-[#7f3a28]">Browser storage is unavailable. Changes may be lost if you refresh.</p>}
        {children}
      </main>
      {footer}
    </div>
  );
}
