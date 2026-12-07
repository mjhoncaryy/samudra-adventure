import { RENTAL_CONFIG } from './config.ts';

export type PricedKind = 'rental' | 'sale';
export type PlanType = 'full' | 'deposit';

export interface PriceableLine {
  kind: PricedKind;
  unitPrice: number;
  quantity: number;
}

export interface OrderTotals {
  rentalSubtotal: number;
  saleSubtotal: number;
  deliveryFee: number;
  total: number;
}

export interface PaymentAmounts {
  amountDueNow: number;
  amountDueAtPickup: number;
}

const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  return rupiahFormatter.format(Math.round(amount));
}

export function calculateLineTotal(kind: PricedKind, unitPrice: number, quantity: number, nights: number): number {
  if (kind === 'sale') {
    return unitPrice * quantity;
  }
  return unitPrice * quantity * nights;
}

export function calculateOrderTotals(
  lines: PriceableLine[],
  nights: number,
  deliveryFee = 0,
): OrderTotals {
  let rentalSubtotal = 0;
  let saleSubtotal = 0;
  for (const line of lines) {
    const lineTotal = calculateLineTotal(line.kind, line.unitPrice, line.quantity, nights);
    if (line.kind === 'sale') {
      saleSubtotal += lineTotal;
    } else {
      rentalSubtotal += lineTotal;
    }
  }
  return {
    rentalSubtotal,
    saleSubtotal,
    deliveryFee,
    total: rentalSubtotal + saleSubtotal + deliveryFee,
  };
}

/**
 * PRD Section 8.4:
 * - full: pay 100% now
 * - deposit: ceil(rental_subtotal * 0.5) + sale_subtotal + delivery_fee now; remainder at pickup/delivery
 */
export function calculatePaymentPlan(totals: OrderTotals, plan: PlanType): PaymentAmounts {
  if (plan === 'full') {
    return {
      amountDueNow: totals.total,
      amountDueAtPickup: 0,
    };
  }
  const amountDueNow =
    Math.ceil(totals.rentalSubtotal * RENTAL_CONFIG.depositRate) +
    totals.saleSubtotal +
    totals.deliveryFee;
  return {
    amountDueNow,
    amountDueAtPickup: totals.total - amountDueNow,
  };
}
