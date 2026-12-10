import { useEffect, useId, useRef } from 'react';
import { closeDialog, openDialog } from '../../lib/dialogMotion';
import { useBackdropClose } from './Sheet';
import { SuccessTick } from './SuccessTick';

/**
 * A short "done" pop-up in the middle of the screen: the tick, what happened, and OK. It closes by
 * itself after a few seconds, or with OK, Escape or a tap outside.
 */
export function SuccessPopup({ open, title, message, onClose, autoCloseMs = 3500 }: { open: boolean; title: string; message?: string; onClose: () => void; autoCloseMs?: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const backdrop = useBackdropClose(ref, onClose);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && (!el.open || el.dataset.closing !== undefined)) openDialog(el);
    if (!open) closeDialog(el);
  }, [open]);

  useEffect(() => {
    if (!open || !autoCloseMs) return;
    const t = setTimeout(onClose, autoCloseMs);
    return () => clearTimeout(t);
  }, [open, autoCloseMs, onClose]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      {...backdrop.handlers}
      className="motion-pop popover w-[min(22rem,calc(100vw-2rem))] animate-pop-in p-0 text-ink backdrop:animate-fade-in backdrop:bg-black/60"
    >
      {open && (
        <div className="flex flex-col items-center gap-3 px-6 pb-6 pt-7 text-center">
          <SuccessTick className="h-16 w-16 text-status-in" />
          <h2 id={titleId} className="text-lg font-semibold leading-tight">
            {title}
          </h2>
          {message && <p className="text-sm text-ink-soft">{message}</p>}
          <button type="button" className="btn-primary mt-1 w-full" onClick={onClose} autoFocus>
            OK
          </button>
        </div>
      )}
    </dialog>
  );
}
