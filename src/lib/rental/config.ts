export const RENTAL_CONFIG = {
  businessTimezone: 'Asia/Jakarta',
  utcOffset: '+07:00',
  openHour: 6,
  closeHour: 20,
  maxDays: 10,
  holdMinutes: 15,
  depositRate: 0.5,
  // Estimated delivery pricing constants (PRD Section 8.3)
  roadFactor: 1.3,
  baseKm: 3,
  baseFee: 10000,
  perKmFee: 3000,
  maxKm: 25,
} as const;

export const HOUR_SLOTS: number[] = Array.from(
  { length: RENTAL_CONFIG.closeHour - RENTAL_CONFIG.openHour + 1 },
  (_, i) => RENTAL_CONFIG.openHour + i,
);

export function formatHourSlot(hour: number): string {
  return `${String(hour).padStart(2, '0')}.00`;
}
