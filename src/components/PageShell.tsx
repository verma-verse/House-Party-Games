import type { ReactNode } from 'react';
import { Link } from 'react-router';

export function PageShell({ children, onEndGame, storageOkay = true, deviceLabel = 'On this device only' }: {
  children: ReactNode;
  onEndGame?: () => void;
  storageOkay?: boolean;
  deviceLabel?: string;
}) {
  return (
    <div className="min-h-dvh">
      <header className={`mx-auto flex w-full max-w-6xl items-center justify-between gap-4 border-b border-line bg-paper px-5 py-5 sm:px-8 ${onEndGame ? 'sticky top-0 z-30' : ''}`}>
        <Link to="/" className="text-2xl font-extrabold tracking-tighter">houseparty<span className="text-coral">.</span></Link>
        {onEndGame ? (
          <button type="button" onClick={onEndGame} className="rounded-xl border border-[#ddbfb6] bg-white px-3 py-2 text-sm font-bold text-[#8b3d29] hover:bg-[#fbeddc]">End game</button>
        ) : (
          <span className="text-xs text-moss-muted">{deviceLabel}</span>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 pb-12 sm:px-8 sm:py-12">
        {!storageOkay && <p role="status" className="mx-auto mb-5 max-w-2xl rounded-xl border border-[#e4caaa] bg-[#fbeddc] p-3 text-sm text-[#7f3a28]">Browser storage is unavailable. Changes may be lost if you refresh.</p>}
        {children}
      </main>
    </div>
  );
}
