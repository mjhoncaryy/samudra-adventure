import { create } from 'zustand';

export type NotifyTone = 'ok' | 'warn' | 'err';

export interface NotifyAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface ToastInput {
  tone: NotifyTone;
  title?: string;
  message: string;
  details?: string[];
  action?: NotifyAction;
  durationMs?: number;
}

export interface ToastItem extends ToastInput {
  id: string;
  durationMs: number;
}

export interface ModalItem {
  tone: NotifyTone;
  title: string;
  message: string;
  details?: string[];
  action?: NotifyAction;
  closeLabel?: string;
}

interface NotifyState {
  toasts: ToastItem[];
  modal: ModalItem | null;
  pushToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
  openModal: (modal: ModalItem) => void;
  closeModal: () => void;
}

const MAX_TOASTS = 4;
let seq = 0;

function defaultDuration(tone: NotifyTone): number {
  return tone === 'err' ? 6500 : 4500;
}

function nextToastId(): string {
  seq += 1;
  return `toast-${Date.now()}-${seq}`;
}

export const useNotifyStore = create<NotifyState>((set, get) => ({
  toasts: [],
  modal: null,
  pushToast: (input) => {
    const existing = get().toasts.find(
      (t) =>
        t.tone === input.tone &&
        (t.title ?? '') === (input.title ?? '') &&
        t.message === input.message
    );
    const id = nextToastId();
    const item: ToastItem = {
      ...input,
      id,
      durationMs: input.durationMs ?? defaultDuration(input.tone),
    };
    set((state) => {
      const filtered = existing
        ? state.toasts.filter((t) => t.id !== existing.id)
        : state.toasts;
      const next = [...filtered, item];
      return { toasts: next.slice(-MAX_TOASTS) };
    });
    return id;
  },
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),
}));

export const notify = {
  toast: (input: ToastInput): string => useNotifyStore.getState().pushToast(input),
  modal: (modal: ModalItem): void => useNotifyStore.getState().openModal(modal),
  dismissToast: (id: string): void => useNotifyStore.getState().dismissToast(id),
  closeModal: (): void => useNotifyStore.getState().closeModal(),
};
