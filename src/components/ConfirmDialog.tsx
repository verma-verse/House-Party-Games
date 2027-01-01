import { useId, useLayoutEffect, useRef } from 'react';

export interface Confirmation {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export function ConfirmDialog({ confirmation, onDismiss }: {
  confirmation: Confirmation;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={event => {
        event.preventDefault();
        onDismiss();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[90vw] max-w-sm overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-ink shadow-2xl backdrop:bg-scrim/65 sm:p-7"
    >
      <h2 id={titleId} className="break-words text-xl font-extrabold tracking-tight">{confirmation.title}</h2>
      <p id={descriptionId} className="mt-3 break-words text-sm leading-relaxed text-muted">{confirmation.description}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
        <button
          ref={cancelRef}
          type="button"
          className="flex-1 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-bold text-secondary hover:bg-paper"
          onClick={onDismiss}
        >
          Cancel
        </button>
        <button
          type="button"
          className="flex-1 rounded-xl bg-danger-solid px-4 py-3 text-sm font-bold text-on-danger hover:bg-danger-hover"
          onClick={() => {
            onDismiss();
            confirmation.onConfirm();
          }}
        >
          {confirmation.confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
