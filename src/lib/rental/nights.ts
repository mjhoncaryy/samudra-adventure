import { RENTAL_CONFIG } from './config.ts';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getJakartaDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: RENTAL_CONFIG.businessTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function addDaysToDateString(dateStr: string, offsetDays: number): string {
  const utc = parseDateStringToUtcMs(dateStr);
  const next = new Date(utc + offsetDays * MS_PER_DAY);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateStringToUtcMs(dateStr: string): number {
  const match = DATE_RE.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function toJakartaIso(dateStr: string, hour: number): string {
  const hh = String(hour).padStart(2, '0');
  return `${dateStr}T${hh}:00:00${RENTAL_CONFIG.utcOffset}`;
}

export function parseJakartaIsoToParts(iso: string): { date: string; hour: number } | null {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: RENTAL_CONFIG.businessTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(parsed);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  const hourStr = parts.find((p) => p.type === 'hour')?.value;
  if (!year || !month || !day || !hourStr) return null;
  const hour = Number(hourStr) === 24 ? 0 : Number(hourStr);
  return { date: `${year}-${month}-${day}`, hour };
}

export function getCalendarDaysDiff(pickupDate: string, returnDate: string): number {
  return Math.round((parseDateStringToUtcMs(returnDate) - parseDateStringToUtcMs(pickupDate)) / MS_PER_DAY);
}

/**
 * PRD Section 8.1:
 * days = date(return_at) - date(pickup_at) in Asia/Jakarta
 * nights = max(days, 1) so same-day rental counts as 1 night.
 */
export function calculateNights(pickupAtIso: string, returnAtIso: string): number {
  const pickup = parseJakartaIsoToParts(pickupAtIso);
  const ret = parseJakartaIsoToParts(returnAtIso);
  if (!pickup || !ret) {
    throw new Error('Format tanggal sewa tidak valid.');
  }
  const days = getCalendarDaysDiff(pickup.date, ret.date);
  return Math.max(days, 1);
}

export interface PeriodValidationResult {
  valid: boolean;
  error?: string;
  nights?: number;
  days?: number;
  isSameDay?: boolean;
  pickupAt?: string;
  returnAt?: string;
}

export function validateRentalPeriod(
  pickupDate: string,
  pickupHour: number,
  returnDate: string,
  returnHour: number,
  todayJakarta: string = getJakartaDateString(),
): PeriodValidationResult {
  if (!DATE_RE.test(pickupDate) || !DATE_RE.test(returnDate)) {
    return { valid: false, error: 'Pilih tanggal ambil dan tanggal kembali terlebih dahulu.' };
  }
  if (
    !Number.isInteger(pickupHour) ||
    !Number.isInteger(returnHour) ||
    pickupHour < RENTAL_CONFIG.openHour ||
    pickupHour > RENTAL_CONFIG.closeHour ||
    returnHour < RENTAL_CONFIG.openHour ||
    returnHour > RENTAL_CONFIG.closeHour
  ) {
    return {
      valid: false,
      error: 'Jam ambil dan kembali harus di antara 06.00 sampai 20.00 WIB.',
    };
  }
  if (pickupDate < todayJakarta) {
    return { valid: false, error: 'Tanggal ambil tidak boleh di masa lalu.' };
  }
  const days = getCalendarDaysDiff(pickupDate, returnDate);
  if (days < 0) {
    return { valid: false, error: 'Tanggal kembali tidak boleh lebih awal dari tanggal ambil.' };
  }
  if (days === 0 && returnHour <= pickupHour) {
    return {
      valid: false,
      error: 'Untuk sewa di hari yang sama, jam kembali harus lebih lambat dari jam ambil.',
    };
  }
  if (days > RENTAL_CONFIG.maxDays) {
    return {
      valid: false,
      error: `Lama sewa maksimal ${RENTAL_CONFIG.maxDays} hari sejak tanggal ambil.`,
    };
  }
  const pickupAt = toJakartaIso(pickupDate, pickupHour);
  const returnAt = toJakartaIso(returnDate, returnHour);
  const nights = Math.max(days, 1);
  return {
    valid: true,
    nights,
    days,
    isSameDay: days === 0,
    pickupAt,
    returnAt,
  };
}

/**
 * PRD Section 8.5:
 * Every Jakarta calendar date d with date(pickup_at) <= d < date(pickup_at) + nights.
 * A same-day rental (nights = 1) occupies its pickup date.
 */
export function getOccupiedNights(pickupAtIso: string, nights: number): string[] {
  const pickup = parseJakartaIsoToParts(pickupAtIso);
  if (!pickup || nights < 1) return [];
  const dates: string[] = [];
  for (let i = 0; i < nights; i += 1) {
    dates.push(addDaysToDateString(pickup.date, i));
  }
  return dates;
}

export function formatJakartaDate(isoOrDate: string, includeWeekday = true): string {
  const d = DATE_RE.test(isoOrDate) ? new Date(`${isoOrDate}T12:00:00+07:00`) : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: RENTAL_CONFIG.businessTimezone,
    weekday: includeWeekday ? 'long' : undefined,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatJakartaDateTime(iso: string, compact = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: RENTAL_CONFIG.businessTimezone,
    weekday: compact ? 'short' : 'long',
    day: 'numeric',
    month: 'short',
    year: compact ? undefined : 'numeric',
  }).format(d);
  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: RENTAL_CONFIG.businessTimezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(d)
    .replace(':', '.');
  return compact ? `${datePart}, ${timePart}` : `${datePart} pukul ${timePart} WIB`;
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: RENTAL_CONFIG.businessTimezone,
    day: 'numeric',
    month: 'short',
  }).format(d);
}
