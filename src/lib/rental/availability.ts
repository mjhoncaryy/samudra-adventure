import type { Order, OrderStatus, Product } from '../../types/domain.ts';
import { getJakartaDateString, getOccupiedNights } from './nights.ts';

export function getEffectiveOrderStatus(order: Order, nowMs: number = Date.now()): OrderStatus {
  if (order.status === 'pending_payment' && new Date(order.expiresAt).getTime() <= nowMs) {
    return 'expired';
  }
  return order.status;
}

export function isOrderActive(order: Order, nowMs: number = Date.now()): boolean {
  const status = getEffectiveOrderStatus(order, nowMs);
  return status === 'paid' || status === 'pending_payment';
}

/**
 * Computes per-variant availability for the requested date range (PRD Section 8.5).
 * shortcut: runs client-side over demo orders; Supabase RPC `get_availability` replaces this in backend phase.
 */
export function computeAvailabilityMap(
  products: Product[],
  orders: Order[],
  pickupAtIso: string | null,
  nights: number | null,
  nowMs: number = Date.now(),
): Record<string, number> {
  const activeOrders = orders.filter((o) => isOrderActive(o, nowMs));
  const pendingOrders = activeOrders.filter((o) => o.status === 'pending_payment');

  const requestedNights =
    pickupAtIso && nights && nights >= 1 ? getOccupiedNights(pickupAtIso, nights) : [];
  const requestedSet = new Set(requestedNights);

  // Map variantId -> date -> booked rental qty
  const rentalBookedByDate = new Map<string, Map<string, number>>();
  if (requestedSet.size > 0) {
    for (const order of activeOrders) {
      const orderNights = getOccupiedNights(order.pickupAt, order.nights);
      const overlapping = orderNights.filter((d) => requestedSet.has(d));
      if (overlapping.length === 0) continue;

      for (const item of order.items) {
        if (item.kind !== 'rental') continue;
        let dateMap = rentalBookedByDate.get(item.variantId);
        if (!dateMap) {
          dateMap = new Map<string, number>();
          rentalBookedByDate.set(item.variantId, dateMap);
        }
        for (const d of overlapping) {
          dateMap.set(d, (dateMap.get(d) ?? 0) + item.quantity);
        }
      }
    }
  }

  // Pending unexpired sale reservations (paid sale orders already decremented stock)
  const pendingSaleBooked = new Map<string, number>();
  for (const order of pendingOrders) {
    for (const item of order.items) {
      if (item.kind !== 'sale') continue;
      pendingSaleBooked.set(item.variantId, (pendingSaleBooked.get(item.variantId) ?? 0) + item.quantity);
    }
  }

  const result: Record<string, number> = {};
  for (const product of products) {
    for (const variant of product.variants) {
      if (product.kind === 'sale') {
        const reserved = pendingSaleBooked.get(variant.id) ?? 0;
        result[variant.id] = Math.max(0, variant.stock - reserved);
      } else if (requestedSet.size === 0) {
        result[variant.id] = variant.stock;
      } else {
        const dateMap = rentalBookedByDate.get(variant.id);
        let peak = 0;
        if (dateMap) {
          for (const qty of dateMap.values()) {
            if (qty > peak) peak = qty;
          }
        }
        result[variant.id] = Math.max(0, variant.stock - peak);
      }
    }
  }
  return result;
}

export function getUnitsOutToday(
  variantId: string,
  orders: Order[],
  todayJakarta: string = getJakartaDateString(),
  nowMs: number = Date.now(),
): number {
  let count = 0;
  for (const order of orders) {
    if (getEffectiveOrderStatus(order, nowMs) !== 'paid') continue;
    const occupied = getOccupiedNights(order.pickupAt, order.nights);
    if (!occupied.includes(todayJakarta)) continue;
    for (const item of order.items) {
      if (item.kind === 'rental' && item.variantId === variantId) {
        count += item.quantity;
      }
    }
  }
  return count;
}

export interface AffectedBookingNight {
  date: string;
  booked: number;
  orderNumbers: string[];
}

/**
 * FR-ADM-08: Checks whether lowering variant stock falls below units already booked on any today/future night.
 */
export function findAffectedFutureBookings(
  variantId: string,
  newStock: number,
  orders: Order[],
  todayJakarta: string = getJakartaDateString(),
  nowMs: number = Date.now(),
): AffectedBookingNight[] {
  const byDate = new Map<string, { booked: number; orderNumbers: Set<string> }>();
  for (const order of orders) {
    if (!isOrderActive(order, nowMs)) continue;
    const orderQty = order.items
      .filter((i) => i.kind === 'rental' && i.variantId === variantId)
      .reduce((sum, i) => sum + i.quantity, 0);
    if (orderQty === 0) continue;

    for (const d of getOccupiedNights(order.pickupAt, order.nights)) {
      if (d < todayJakarta) continue;
      const entry = byDate.get(d) ?? { booked: 0, orderNumbers: new Set<string>() };
      entry.booked += orderQty;
      entry.orderNumbers.add(order.orderNumber);
      byDate.set(d, entry);
    }
  }

  return Array.from(byDate.entries())
    .filter(([, entry]) => entry.booked > newStock)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, entry]) => ({
      date,
      booked: entry.booked,
      orderNumbers: Array.from(entry.orderNumbers),
    }));
}
