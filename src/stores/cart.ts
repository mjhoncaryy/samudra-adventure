'use client';

import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CartLine, RentalPeriod } from '@/types/domain';

interface UserCart {
  period: RentalPeriod | null;
  lines: CartLine[];
}

interface CartStoreState {
  byUser: Record<string, UserCart>;
  guestPeriod: RentalPeriod | null;
  lastSnapshotByOrder: Record<string, { userId: string; period: RentalPeriod; lines: CartLine[] }>;
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  setGuestPeriod: (period: RentalPeriod | null) => void;
  setPeriod: (userId: string, period: RentalPeriod | null) => void;
  addItem: (
    userId: string,
    variantId: string,
    quantity: number,
    maxAvailable: number,
  ) => { added: number; totalInCart: number; capped: boolean };
  updateQuantity: (userId: string, variantId: string, quantity: number) => void;
  removeItem: (userId: string, variantId: string) => void;
  clearCart: (userId: string, saveForOrderId?: string) => void;
  restoreFromOrder: (orderId: string) => boolean;
}

const EMPTY_LINES: CartLine[] = [];
const EMPTY_CART: UserCart = { period: null, lines: EMPTY_LINES };

export function useUserCart(userId: string | null): UserCart {
  const entry = useCartStore((s) => (userId ? s.byUser[userId] : undefined));
  const guestPeriod = useCartStore((s) => s.guestPeriod);

  return useMemo<UserCart>(
    () => ({
      period: entry?.period ?? guestPeriod,
      lines: entry?.lines ?? EMPTY_LINES,
    }),
    [entry, guestPeriod],
  );
}

export function selectCartItemCount(state: CartStoreState, userId: string | null): number {
  if (!userId) return 0;
  const lines = state.byUser[userId]?.lines ?? [];
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

/**
 * PRD FR-CART-01 & FR-CART-02:
 * Persisted client-side cart keyed by user id. Stores only period + { variantId, quantity }.
 * Prices are never stored in cart; always recomputed from live catalog.
 */
export const useCartStore = create<CartStoreState>()(
  persist(
    (set, get) => ({
      byUser: {},
      guestPeriod: null,
      lastSnapshotByOrder: {},
      hydrated: false,

      setHydrated: (value) => set({ hydrated: value }),

      setGuestPeriod: (period) => set({ guestPeriod: period }),

      setPeriod: (userId, period) =>
        set((state) => {
          const prev = state.byUser[userId] ?? EMPTY_CART;
          return {
            guestPeriod: period,
            byUser: {
              ...state.byUser,
              [userId]: { ...prev, period },
            },
          };
        }),

      addItem: (userId, variantId, quantity, maxAvailable) => {
        const cleanQty = Math.max(1, Math.floor(quantity));
        const cap = Math.max(0, Math.floor(maxAvailable));
        const current = get().byUser[userId] ?? { period: get().guestPeriod, lines: [] };
        const existing = current.lines.find((l) => l.variantId === variantId);
        const existingQty = existing?.quantity ?? 0;
        const desired = existingQty + cleanQty;
        const nextQty = Math.min(desired, cap);
        const added = Math.max(0, nextQty - existingQty);

        if (nextQty <= 0) {
          return { added: 0, totalInCart: existingQty, capped: true };
        }

        const nextLines = existing
          ? current.lines.map((l) => (l.variantId === variantId ? { ...l, quantity: nextQty } : l))
          : [...current.lines, { variantId, quantity: nextQty }];

        set((state) => ({
          byUser: {
            ...state.byUser,
            [userId]: { ...current, lines: nextLines },
          },
        }));

        return { added, totalInCart: nextQty, capped: desired > cap };
      },

      updateQuantity: (userId, variantId, quantity) =>
        set((state) => {
          const current = state.byUser[userId];
          if (!current) return state;
          const clean = Math.floor(quantity);
          const nextLines =
            clean <= 0
              ? current.lines.filter((l) => l.variantId !== variantId)
              : current.lines.map((l) => (l.variantId === variantId ? { ...l, quantity: clean } : l));
          return {
            byUser: {
              ...state.byUser,
              [userId]: { ...current, lines: nextLines },
            },
          };
        }),

      removeItem: (userId, variantId) =>
        set((state) => {
          const current = state.byUser[userId];
          if (!current) return state;
          return {
            byUser: {
              ...state.byUser,
              [userId]: {
                ...current,
                lines: current.lines.filter((l) => l.variantId !== variantId),
              },
            },
          };
        }),

      clearCart: (userId, saveForOrderId) =>
        set((state) => {
          const current = state.byUser[userId];
          if (!current) return state;
          const nextSnapshots = { ...state.lastSnapshotByOrder };
          if (saveForOrderId && current.period && current.lines.length > 0) {
            nextSnapshots[saveForOrderId] = {
              userId,
              period: current.period,
              lines: current.lines,
            };
          }
          return {
            lastSnapshotByOrder: nextSnapshots,
            byUser: {
              ...state.byUser,
              [userId]: { ...current, lines: [] },
            },
          };
        }),

      restoreFromOrder: (orderId) => {
        const snap = get().lastSnapshotByOrder[orderId];
        if (!snap) return false;
        set((state) => ({
          byUser: {
            ...state.byUser,
            [snap.userId]: { period: snap.period, lines: snap.lines },
          },
        }));
        return true;
      },
    }),
    {
      name: 'sa-cart-v2',
      partialize: (state) => ({
        byUser: state.byUser,
        guestPeriod: state.guestPeriod,
        lastSnapshotByOrder: state.lastSnapshotByOrder,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
