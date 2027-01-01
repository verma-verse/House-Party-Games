const REPOSITORY = 'https://github.com/verma-verse/House-Party-Games';
const FEEDBACK_EMAIL = 'mailto:ashishkv.2016@gmail.com,nprabhat2002@gmail.com?subject=Houseparty%20Feedback';

export function CommunityFooter() {
  return (
    <footer className="mx-auto w-full max-w-6xl px-5 pb-8 sm:px-8 sm:pb-12">
      <section aria-labelledby="community-title" className="flex flex-col items-start gap-4 community-card rounded-3xl border-2 border-community-line bg-community p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 id="community-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">Help us make it more fun.</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-secondary">Got a game idea, a bug to report, or just something to say?</p>
        </div>
        <a href={FEEDBACK_EMAIL} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-4 py-3 text-sm font-bold text-on-primary hover:bg-primary-hover">
          Give feedback
        </a>
      </section>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <p className="text-sm font-semibold text-muted">Enjoying houseparty<span className="text-brand">?</span></p>
        <a href={REPOSITORY} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-bold text-secondary hover:bg-selection">
          <span aria-hidden="true" className="text-lg leading-none">☆</span> Star on GitHub
        </a>
      </div>
    </footer>
  );
}
