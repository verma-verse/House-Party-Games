import { Link, Navigate, useParams } from 'react-router';
import { PageShell } from '../components/PageShell';
import { GAME_GUIDES } from '../data/gameGuides';

function SectionContents({ section }: { section: (typeof GAME_GUIDES)[string]['sections'][number] }) {
  return (
    <section className="rounded-3xl border border-line bg-white p-5 sm:p-7">
      <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">{section.title}</h2>
      {section.intro && <p className="mt-3 text-sm leading-relaxed text-moss-muted sm:text-base">{section.intro}</p>}
      {section.paragraphs?.map((paragraph, index) => (
        <p key={index} className="mt-3 text-sm leading-relaxed text-moss-muted sm:text-base">{paragraph}</p>
      ))}
      {section.steps && (
        <ol className="mt-4 space-y-3">
          {section.steps.map((step, index) => (
            <li key={index} className="flex gap-3 text-sm leading-relaxed sm:text-base">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e3eedb] text-xs font-extrabold text-moss">{index + 1}</span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      )}
      {section.bullets && (
        <ul className="mt-4 space-y-2 pl-5 text-sm leading-relaxed text-moss-muted marker:text-moss sm:text-base">
          {section.bullets.map((bullet, index) => <li key={index} className="list-disc">{bullet}</li>)}
        </ul>
      )}
      {section.table && (
        <div className="mt-5 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
            <thead className="bg-paper text-xs uppercase tracking-wide text-moss-muted">
              <tr>{section.table.headers.map((header, index) => <th key={index} className="px-4 py-3 font-bold">{header}</th>)}</tr>
            </thead>
            <tbody>
              {section.table.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-t border-line align-top">
                  {row.map((cell, cellIndex) => <td key={cellIndex} className="px-4 py-3 leading-relaxed">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {section.note && (
        <aside className="mt-5 rounded-2xl border border-[#d7e2d1] bg-[#f0f5ed] p-4 text-sm leading-relaxed text-moss">
          {section.note}
        </aside>
      )}
    </section>
  );
}

export function HowToPlayPage() {
  const { gameId } = useParams();
  const guide = gameId ? GAME_GUIDES[gameId] : undefined;
  if (!guide) return <Navigate to="/" replace />;

  return (
    <PageShell deviceLabel="How to play">
      <div className="mx-auto max-w-4xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-moss-muted hover:text-ink">
          <span aria-hidden="true">←</span> All games
        </Link>

        <header className={'mt-5 rounded-3xl border p-6 sm:p-9 ' + guide.heroClass}>
          <p className="text-xs font-extrabold uppercase tracking-[0.16em]">How to play</p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-6xl">{guide.title}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed sm:text-base">{guide.summary}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <span className="rounded-full bg-white/70 px-3 py-1.5 text-xs font-bold">{guide.players}</span>
            <span className="rounded-full bg-white/70 px-3 py-1.5 text-xs font-bold">{guide.devices}</span>
            <span className="rounded-full bg-white/70 px-3 py-1.5 text-xs font-bold">{guide.category}</span>
          </div>
        </header>

        <section className="mt-5 rounded-3xl border border-line bg-white p-5 sm:p-7">
          <p className="text-xs font-extrabold uppercase tracking-wide text-moss-muted">The goal</p>
          <p className="mt-2 text-base font-semibold leading-relaxed sm:text-lg">{guide.objective}</p>
        </section>

        <nav aria-label="Guide contents" className="mt-6 rounded-3xl border border-line bg-white p-5">
          <h2 className="text-sm font-extrabold">In this guide</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {guide.sections.map((section, index) => (
              <a key={section.title} href={'#guide-section-' + index} className="rounded-full border border-line bg-paper px-3 py-2 text-xs font-semibold text-moss hover:bg-[#e3eedb]">
                {section.title}
              </a>
            ))}
          </div>
        </nav>

        <div className="mt-5 space-y-4">
          {guide.sections.map((section, index) => (
            <div key={section.title} id={'guide-section-' + index} className="scroll-mt-6">
              <SectionContents section={section} />
            </div>
          ))}
        </div>

        <footer className="mt-7 flex flex-col items-start justify-between gap-4 rounded-3xl bg-ink p-6 text-white sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-2xl font-extrabold">Ready to play?</h2>
            <p className="mt-1 text-sm text-white/70">Gather your group and start a new {guide.title} game.</p>
          </div>
          <Link to={guide.playPath} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-ink hover:bg-[#e3eedb]">
            Play {guide.title}
          </Link>
        </footer>
      </div>
    </PageShell>
  );
}
