'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  useNotifyStore,
  type ModalItem,
  type NotifyTone,
  type ToastItem,
} from '@/stores/notify';

const TOAST_EXIT_MS = 180;
const MODAL_EXIT_MS = 160;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

const TONE_BORDER: Record<NotifyTone, string> = {
  ok: 'border-line',
  warn: 'border-warn-ink/40',
  err: 'border-danger/50',
};

const TONE_BADGE: Record<NotifyTone, string> = {
  ok: 'border-ok text-ok',
  warn: 'border-warn-ink bg-warn-bg text-warn-ink',
  err: 'border-danger text-danger',
};

function ToneGlyph({ tone, size = 'sm' }: { tone: NotifyTone; size?: 'sm' | 'lg' }) {
  const glyph = tone === 'ok' ? '✓' : '!';
  const dims =
    size === 'lg'
      ? 'h-12 w-12 text-xl border-2'
      : 'mt-0.5 h-6 w-6 text-xs border-2 shrink-0';

  return (
    <span
      aria-hidden="true"
      className={`grid place-items-center rounded-full font-bold leading-none ${dims} ${TONE_BADGE[tone]}`}
    >
      {glyph}
    </span>
  );
}

function ToastCard({
  toast,
  isClosing,
  onRequestClose,
}: {
  toast: ToastItem;
  isClosing: boolean;
  onRequestClose: (id: string) => void;
}) {
  const timerRef = useRef<number | null>(null);
  const remainingRef = useRef(toast.durationMs);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (isClosing || toast.durationMs <= 0) return;
    remainingRef.current = toast.durationMs;
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      onRequestClose(toast.id);
    }, remainingRef.current);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [toast.id, toast.durationMs, isClosing, onRequestClose]);

  function pause() {
    if (timerRef.current === null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
    remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
  }

  function resume() {
    if (isClosing || toast.durationMs <= 0 || timerRef.current !== null) return;
    if (remainingRef.current <= 200) {
      onRequestClose(toast.id);
      return;
    }
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      onRequestClose(toast.id);
    }, remainingRef.current);
  }

  const action = toast.action;

  return (
    <div
      role={toast.tone === 'err' ? 'alert' : 'status'}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
      style={{ boxShadow: 'var(--shadow)' }}
      className={`pointer-events-auto grid grid-cols-[auto_1fr_auto] items-start gap-3 rounded-2xl border bg-surface p-4 text-sm text-ink will-change-transform ${
        TONE_BORDER[toast.tone]
      } ${isClosing ? 'notify-toast-out pointer-events-none' : 'notify-toast-in'}`}
    >
      <ToneGlyph tone={toast.tone} />
      <div className="min-w-0 break-words">
        {toast.title && (
          <p className="m-0 font-semibold leading-snug text-ink">{toast.title}</p>
        )}
        <p className={`${toast.title ? 'mt-0.5 text-muted' : 'font-medium text-ink'} m-0 leading-relaxed`}>
          {toast.message}
        </p>
        {toast.details && toast.details.length > 0 && (
          <ul className="mt-1.5 mb-0 list-disc pl-4 text-xs text-muted space-y-0.5">
            {toast.details.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        )}
        {action && (
          <div className="-mb-2 mt-1">
            {action.href ? (
              <Link
                href={action.href}
                onClick={() => onRequestClose(toast.id)}
                className="inline-flex min-h-[44px] items-center text-sm font-semibold text-brand underline underline-offset-3 hover:text-brand-hover"
              >
                {action.label}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onRequestClose(toast.id);
                  action.onClick?.();
                }}
                className="inline-flex min-h-[44px] items-center bg-transparent p-0 text-sm font-semibold text-brand underline underline-offset-3 hover:text-brand-hover cursor-pointer"
              >
                {action.label}
              </button>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label="Tutup notifikasi"
        onClick={() => onRequestClose(toast.id)}
        className="-mr-2 -my-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg leading-none text-muted transition-colors hover:bg-surface-2 hover:text-ink cursor-pointer"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

function NotifyModal({
  modal,
  isClosing,
  onClose,
}: {
  modal: ModalItem;
  isClosing: boolean;
  onClose: () => void;
}) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isClosing) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();
    return () => {
      previous?.focus();
    };
  }, [modal, isClosing]);

  const action = modal.action;

  return (
    <div
      onClick={(e) => {
        if (!isClosing && e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 ${
        isClosing ? 'notify-backdrop-out pointer-events-none' : 'notify-backdrop-in'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="notify-modal-title"
        aria-describedby="notify-modal-desc"
        style={{ boxShadow: 'var(--shadow)' }}
        className={`w-full max-w-[420px] rounded-2xl border border-line bg-surface p-6 text-ink will-change-transform ${
          isClosing ? 'notify-modal-out' : 'notify-modal-in'
        }`}
      >
        <div className="flex flex-col items-start gap-3">
          <ToneGlyph tone={modal.tone} size="lg" />
          <h2 id="notify-modal-title" className="m-0 text-xl font-bold tracking-[-0.015em] text-ink">
            {modal.title}
          </h2>
          <p id="notify-modal-desc" className="m-0 text-sm leading-relaxed text-muted break-words">
            {modal.message}
          </p>
          {modal.details && modal.details.length > 0 && (
            <ul className="m-0 w-full list-disc rounded-xl border border-line bg-surface-2 py-3 pl-7 pr-4 text-xs text-ink space-y-1">
              {modal.details.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className={`btn min-h-[44px] w-full sm:w-auto ${action ? '' : 'btn-primary'}`}
          >
            {modal.closeLabel ?? 'Mengerti'}
          </button>
          {action &&
            (action.href ? (
              <Link
                href={action.href}
                onClick={onClose}
                className="btn btn-primary min-h-[44px] w-full text-center sm:w-auto"
              >
                {action.label}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  action.onClick?.();
                }}
                className="btn btn-primary min-h-[44px] w-full sm:w-auto"
              >
                {action.label}
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

export function NotifyHost() {
  const toasts = useNotifyStore((s) => s.toasts);
  const modal = useNotifyStore((s) => s.modal);
  const dismissToast = useNotifyStore((s) => s.dismissToast);
  const closeModal = useNotifyStore((s) => s.closeModal);

  const [closingToastIds, setClosingToastIds] = useState<string[]>([]);
  const toastExitTimersRef = useRef<Map<string, number>>(new Map());

  const [renderedModal, setRenderedModal] = useState<ModalItem | null>(modal);
  const [modalClosing, setModalClosing] = useState(false);

  const requestCloseToast = useCallback(
    (id: string) => {
      if (toastExitTimersRef.current.has(id)) return;
      if (prefersReducedMotion()) {
        dismissToast(id);
        return;
      }
      setClosingToastIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      const timer = window.setTimeout(() => {
        toastExitTimersRef.current.delete(id);
        setClosingToastIds((prev) => prev.filter((item) => item !== id));
        dismissToast(id);
      }, TOAST_EXIT_MS);
      toastExitTimersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = toastExitTimersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (modal) {
      setRenderedModal(modal);
      setModalClosing(false);
      return;
    }
    if (!renderedModal) return;
    if (prefersReducedMotion()) {
      setRenderedModal(null);
      setModalClosing(false);
      return;
    }
    setModalClosing(true);
    const timer = window.setTimeout(() => {
      setRenderedModal(null);
      setModalClosing(false);
    }, MODAL_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [modal, renderedModal]);

  useEffect(() => {
    if (!modal && toasts.length === 0) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (modal) {
        closeModal();
      } else {
        const latest = [...toasts].reverse().find((t) => !closingToastIds.includes(t.id));
        if (latest) requestCloseToast(latest.id);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, toasts, closingToastIds, closeModal, requestCloseToast]);

  return (
    <>
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Notifikasi"
          className="pointer-events-none fixed inset-x-3 top-[74px] z-50 flex flex-col gap-2.5 sm:inset-x-auto sm:top-auto sm:right-5 sm:bottom-5 sm:w-[min(390px,calc(100vw-40px))]"
        >
          {toasts.map((toast) => (
            <ToastCard
              key={toast.id}
              toast={toast}
              isClosing={closingToastIds.includes(toast.id)}
              onRequestClose={requestCloseToast}
            />
          ))}
        </div>
      )}
      {renderedModal && (
        <NotifyModal
          modal={renderedModal}
          isClosing={modalClosing}
          onClose={closeModal}
        />
      )}
    </>
  );
}
