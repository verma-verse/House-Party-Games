import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { FEEDBACK_CATEGORIES, FEEDBACK_EMAIL_LIMIT, FEEDBACK_GAMES, FEEDBACK_MESSAGE_LIMIT } from '../../shared/feedback';

const REPOSITORY = 'https://github.com/verma-verse/House-Party-Games';
const fieldClass = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-base font-normal text-ink';
const labelClass = 'grid gap-1.5 text-sm font-bold text-moss';

export function CommunityFooter() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  function openFeedback() {
    setStatus(null);
    dialog.current?.showModal();
  }

  async function submitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const message = String(data.get('message') ?? '').trim();
    if (!message) {
      setStatus({ kind: 'error', message: 'Please tell us what is on your mind.' });
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    setStatus(null);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: data.get('category'),
          game: data.get('game'),
          message,
          email: String(data.get('email') ?? '').trim(),
          website: data.get('website'),
        }),
        signal: AbortSignal.timeout(20000),
      });
      const result: { ok?: boolean; error?: string } | null = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true) {
        setStatus({ kind: 'error', message: result?.error || 'Feedback could not be sent. Please try again later.' });
        return;
      }
      form.reset();
      setStatus({ kind: 'success', message: 'Thanks for helping us improve! Your feedback has been submitted.' });
    } catch {
      setStatus({ kind: 'error', message: 'We could not confirm that your feedback was sent. Please check your connection and try again.' });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <footer className="mx-auto w-full max-w-6xl px-5 pb-8 sm:px-8 sm:pb-12">
      <section aria-labelledby="community-title" className="flex flex-col items-start gap-4 rounded-3xl border border-[#cbd8c6] bg-[#e3eedb] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 id="community-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">Help us make it more fun.</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-moss">Got a game idea, a bug to report, or just something to say?</p>
        </div>
        <button ref={trigger} type="button" onClick={openFeedback} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white hover:bg-moss">
          Give feedback
        </button>
      </section>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <p className="text-sm font-semibold text-moss-muted">Enjoying houseparty<span className="text-coral">?</span></p>
        <a href={REPOSITORY} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-bold text-moss hover:bg-[#e3eedb]">
          <span aria-hidden="true" className="text-lg leading-none">☆</span> Star on GitHub
        </a>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="feedback-title"
        aria-describedby="feedback-description"
        className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-3xl border border-line bg-paper p-5 text-ink shadow-xl backdrop:bg-ink/45 sm:p-6"
        onCancel={event => { if (inFlight.current) event.preventDefault(); }}
        onClose={() => trigger.current?.focus()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="feedback-title" className="text-2xl font-extrabold tracking-tight">Help us improve.</h2>
            <p id="feedback-description" className="mt-1 text-sm leading-relaxed text-moss-muted">Tell us how we can make your next game night better.</p>
          </div>
          <button type="button" aria-label="Close feedback" onClick={() => dialog.current?.close()} disabled={submitting} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-2xl leading-none text-moss hover:bg-paper disabled:opacity-50">×</button>
        </div>
        <form className="mt-5" onSubmit={submitFeedback}>
          <fieldset disabled={submitting} className="grid min-w-0 gap-4 disabled:opacity-70">
            <label className={labelClass}>
              Feedback type
              <select name="category" required defaultValue="General feedback" className={fieldClass}>
                {FEEDBACK_CATEGORIES.map(category => <option key={category}>{category}</option>)}
              </select>
            </label>
            <label className={labelClass}>
              Game (optional)
              <select name="game" defaultValue="" className={fieldClass}>
                <option value="">Not game-specific</option>
                {FEEDBACK_GAMES.map(game => <option key={game}>{game}</option>)}
              </select>
            </label>
            <label className={labelClass}>
              Your feedback
              <textarea name="message" rows={4} required maxLength={FEEDBACK_MESSAGE_LIMIT} placeholder="Tell us what's on your mind..." className={fieldClass + ' resize-y'} />
            </label>
            <label className={labelClass}>
              Email (optional)
              <input name="email" type="email" autoComplete="email" maxLength={FEEDBACK_EMAIL_LIMIT} placeholder="you@example.com" className={fieldClass} />
              <span className="text-xs font-normal text-moss-muted">Only needed if you would like a reply.</span>
            </label>
            <div hidden aria-hidden="true">
              <label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
            </div>
            <button type="submit" className="min-h-11 rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white hover:bg-moss disabled:cursor-wait">
              {submitting ? 'Sending…' : 'Send feedback'}
            </button>
          </fieldset>
          {status && (
            <p role={status.kind === 'error' ? 'alert' : 'status'} className={'mt-4 rounded-xl border p-3 text-sm font-semibold ' + (status.kind === 'error' ? 'border-[#ddbfb6] bg-[#fbeddc] text-[#8b3d29]' : 'border-[#cbd8c6] bg-[#e3eedb] text-moss')}>
              {status.message}
            </p>
          )}
        </form>
      </dialog>
    </footer>
  );
}
