import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNights, getOccupiedNights, validateRentalPeriod } from './nights.ts';
import { calculateOrderTotals, calculatePaymentPlan } from './pricing.ts';
import { calculateDeliveryFeeFromDistance, getDeliveryQuote } from './delivery.ts';
import { computeAvailabilityMap, findAffectedFutureBookings } from './availability.ts';
import type { Order, Product } from '../../types/domain.ts';

test('PRD acceptance #3 & #4: rental nights and validation rules', () => {
  // Sat 08:00 -> Sun 17:00 = 1 night
  assert.equal(calculateNights('2026-12-12T08:00:00+07:00', '2026-12-13T17:00:00+07:00'), 1);
  // Sat 17:00 -> Mon 09:00 = 2 nights
  assert.equal(calculateNights('2026-12-12T17:00:00+07:00', '2026-12-14T09:00:00+07:00'), 2);
  // Sat 07:00 -> Sat 18:00 (same day) = 1 night
  const sameDay = validateRentalPeriod('2026-12-12', 7, '2026-12-12', 18, '2026-12-07');
  assert.equal(sameDay.valid, true);
  assert.equal(sameDay.nights, 1);
  assert.equal(sameDay.isSameDay, true);

  // Sat 18:00 -> Sat 07:00 refused
  const reverseSameDay = validateRentalPeriod('2026-12-12', 18, '2026-12-12', 7, '2026-12-07');
  assert.equal(reverseSameDay.valid, false);

  // Operating hour 21:00 refused
  const lateHour = validateRentalPeriod('2026-12-12', 8, '2026-12-13', 21, '2026-12-07');
  assert.equal(lateHour.valid, false);

  // Pickup in past refused
  const pastPickup = validateRentalPeriod('2026-12-06', 8, '2026-12-08', 17, '2026-12-07');
  assert.equal(pastPickup.valid, false);

  // 10 days accepted, 11 days refused
  assert.equal(validateRentalPeriod('2026-12-12', 8, '2026-12-22', 17, '2026-12-07').valid, true);
  assert.equal(validateRentalPeriod('2026-12-12', 8, '2026-12-23', 17, '2026-12-07').valid, false);
});

test('PRD acceptance #5 & #9: pricing, sale items, and deposit plan', () => {
  const totals = calculateOrderTotals(
    [
      { kind: 'rental', unitPrice: 50000, quantity: 1 },
      { kind: 'sale', unitPrice: 20000, quantity: 2 },
    ],
    2,
    31000,
  );
  assert.equal(totals.rentalSubtotal, 100000);
  assert.equal(totals.saleSubtotal, 40000);
  assert.equal(totals.total, 171000);

  const dp = calculatePaymentPlan(totals, 'deposit');
  assert.equal(dp.amountDueNow, 121000);
  assert.equal(dp.amountDueAtPickup, 50000);

  const full = calculatePaymentPlan(totals, 'full');
  assert.equal(full.amountDueNow, 171000);
  assert.equal(full.amountDueAtPickup, 0);
});

test('PRD acceptance #8: delivery fee calculation and max 25 km radius', () => {
  assert.equal(calculateDeliveryFeeFromDistance(2.4), 10000);
  assert.equal(calculateDeliveryFeeFromDistance(3), 10000);
  assert.equal(calculateDeliveryFeeFromDistance(10), 31000);
  assert.equal(calculateDeliveryFeeFromDistance(10.1), 34000);

  const pasirKoja = { lat: -6.9248, lng: 107.5847 };
  const near = getDeliveryQuote(pasirKoja, { lat: -6.92, lng: 107.6 });
  assert.equal(near.withinRadius, true);
  assert.ok(near.fee >= 10000);

  const tooFar = getDeliveryQuote(pasirKoja, { lat: -6.2, lng: 106.8 }); // Jakarta
  assert.equal(tooFar.withinRadius, false);
  assert.equal(tooFar.fee, 0);
});

test('PRD acceptance #6 & #10: overlapping bookings per night and expired pending hold', () => {
  const products: Product[] = [
    {
      id: 'prod_tenda-6p',
      slug: 'tenda-6p',
      categorySlug: 'tenda',
      name: 'Tenda 6P',
      kind: 'rental',
      price: 70000,
      compareAtPrice: null,
      priceNote: null,
      shortSpec: '',
      description: '',
      includes: [],
      notes: null,
      variantLabel: null,
      imagePath: '/img/products/tenda-6p.webp',
      isActive: true,
      sortOrder: 1,
      variants: [
        {
          id: 'var_tenda-6p',
          productId: 'prod_tenda-6p',
          name: 'Forester Enigma 6',
          stock: 3,
          sortOrder: 1,
          isActive: true,
        },
      ],
    },
  ];

  const baseOrder = (id: string, num: string, pickupAt: string, returnAt: string, nights: number, qty: number, status: Order['status'], expiresAt: string): Order => ({
    id,
    orderNumber: num,
    userId: 'u1',
    status,
    fulfillment: 'pickup',
    basecampId: 1,
    pickupAt,
    returnAt,
    nights,
    customerName: 'Test',
    customerPhone: '081234567890',
    deliveryAddress: null,
    deliveryNotes: null,
    deliveryLat: null,
    deliveryLng: null,
    deliveryDistanceKm: null,
    deliveryFee: 0,
    rentalSubtotal: 70000 * qty * nights,
    saleSubtotal: 0,
    total: 70000 * qty * nights,
    paymentPlan: 'full',
    amountDueNow: 70000 * qty * nights,
    amountDueAtPickup: 0,
    termsAcceptedAt: '2026-12-07T08:00:00+07:00',
    expiresAt,
    paidAt: status === 'paid' ? '2026-12-07T08:05:00+07:00' : null,
    createdAt: '2026-12-07T08:00:00+07:00',
    items: [
      {
        id: `oi_${id}`,
        orderId: id,
        variantId: 'var_tenda-6p',
        productSlug: 'tenda-6p',
        productName: 'Tenda 6P',
        variantName: 'Forester Enigma 6',
        kind: 'rental',
        unitPrice: 70000,
        quantity: qty,
        nights,
        lineTotal: 70000 * qty * nights,
      },
    ],
    payment: null,
  });

  assert.deepEqual(getOccupiedNights('2026-12-12T08:00:00+07:00', 2), ['2026-12-12', '2026-12-13']);

  const nowMs = new Date('2026-12-07T10:00:00+07:00').getTime();
  const orders: Order[] = [
    baseOrder('1', 'SA-1', '2026-12-12T08:00:00+07:00', '2026-12-14T17:00:00+07:00', 2, 2, 'paid', '2026-12-07T08:15:00+07:00'),
    baseOrder('2', 'SA-2', '2026-12-13T08:00:00+07:00', '2026-12-15T17:00:00+07:00', 2, 1, 'paid', '2026-12-07T08:15:00+07:00'),
    // Expired pending order should NOT count against availability
    baseOrder('3', 'SA-3', '2026-12-14T08:00:00+07:00', '2026-12-16T17:00:00+07:00', 2, 2, 'pending_payment', '2026-12-07T09:50:00+07:00'),
  ];

  // Night 13 is full (2 + 1 = 3)
  assert.equal(computeAvailabilityMap(products, orders, '2026-12-13T08:00:00+07:00', 1, nowMs)['var_tenda-6p'], 0);
  // 14 to 16 Dec: only order #2 occupies night 14 (1 unit), order #3 expired -> 2 available
  assert.equal(computeAvailabilityMap(products, orders, '2026-12-14T08:00:00+07:00', 2, nowMs)['var_tenda-6p'], 2);

  // FR-ADM-08 warning when lowering stock to 1
  const affected = findAffectedFutureBookings('var_tenda-6p', 1, orders, '2026-12-07', nowMs);
  assert.equal(affected.length, 2); // nights 12 (2) and 13 (3)
  assert.deepEqual(affected[1].orderNumbers, ['SA-1', 'SA-2']);
});
