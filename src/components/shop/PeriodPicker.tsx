'use client';

import { useEffect, useRef, useState } from 'react';
import type { RentalPeriod } from '@/types/domain';
import { HOUR_SLOTS, RENTAL_CONFIG, formatHourSlot } from '@/lib/rental/config';
import {
  addDaysToDateString,
  formatJakartaDate,
  getCalendarDaysDiff,
  getJakartaDateString,
  parseDateStringToUtcMs,
  validateRentalPeriod,
} from '@/lib/rental/nights';
import { DateRangeCalendar, type CalendarStep } from './DateRangeCalendar';

interface PeriodPickerProps {
  value: RentalPeriod | null;
  onApply: (period: RentalPeriod) => void;
  onClear?: () => void;
  id?: string;
  submitLabel?: string;
  compact?: boolean;
}

function getNextWeekendDates(todayStr: string): { sat: string; sun: string } {
  const day = new Date(parseDateStringToUtcMs(todayStr)).getUTCDay(); // 0=Sun..6=Sat
  const daysUntilSat = day === 6 ? 7 : (6 - day + 7) % 7;
  const sat = addDaysToDateString(todayStr, daysUntilSat === 0 ? 7 : daysUntilSat);
  return { sat, sun: addDaysToDateString(sat, 1) };
}

function formatButtonDate(dateStr: string): string {
  if (!dateStr) return 'Pilih tanggal';
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: RENTAL_CONFIG.businessTimezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

/* Purposeful UI glyph communicating calendar date-picker button (R-04). */
function CalendarIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-brand"
    >
      <rect x="2.5" y="4" width="15" height="13.5" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M2.5 8.5h15M6.5 2.5v3M13.5 2.5v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function PeriodPicker({
  value,
  onApply,
  onClear,
  id = 'periode',
  submitLabel = 'Cek ketersediaan',
  compact = false,
}: PeriodPickerProps) {
  const today = getJakartaDateString();
  const [pickupDate, setPickupDate] = useState(value?.pickupDate ?? '');
  const [pickupHour, setPickupHour] = useState<number>(value?.pickupHour ?? 8);
  const [returnDate, setReturnDate] = useState(value?.returnDate ?? '');
  const [returnHour, setReturnHour] = useState<number>(value?.returnHour ?? 17);
  const [error, setError] = useState<string | null>(null);

  const [calendarStep, setCalendarStep] = useState<CalendarStep | null>(null);
  const containerRef = useRef<HTMLFormElement>(null);
  const pickupBtnRef = useRef<HTMLButtonElement>(null);
  const returnBtnRef = useRef<HTMLButtonElement>(null);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<'pickup' | 'return' | 'toggle'>('pickup');

  useEffect(() => {
    setPickupDate(value?.pickupDate ?? '');
    setPickupHour(value?.pickupHour ?? 8);
    setReturnDate(value?.returnDate ?? '');
    setReturnHour(value?.returnHour ?? 17);
    setError(null);
  }, [value]);

  function closeCalendar(restoreFocus = false) {
    setCalendarStep(null);
    if (!restoreFocus) return;
    if (lastTriggerRef.current === 'return') {
      returnBtnRef.current?.focus();
    } else if (lastTriggerRef.current === 'toggle') {
      toggleBtnRef.current?.focus();
    } else {
      pickupBtnRef.current?.focus();
    }
  }

  useEffect(() => {
    if (!calendarStep) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        closeCalendar(true);
      }
    }
    function onPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setCalendarStep(null);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [calendarStep]);

  const liveValidation =
    pickupDate && returnDate
      ? validateRentalPeriod(pickupDate, pickupHour, returnDate, returnHour, today)
      : null;

  function openCalendar(step: CalendarStep) {
    lastTriggerRef.current = step;
    if (calendarStep === step) {
      setCalendarStep(null);
      return;
    }
    setCalendarStep(step === 'return' && !pickupDate ? 'pickup' : step);
    setError(null);
  }

  function handleSelectDay(dateStr: string) {
    setError(null);
    if (calendarStep === 'pickup' || !pickupDate || dateStr < pickupDate) {
      setPickupDate(dateStr);
      if (returnDate) {
        const diff = getCalendarDaysDiff(dateStr, returnDate);
        if (diff < 0 || diff > RENTAL_CONFIG.maxDays) {
          setReturnDate('');
        }
      }
      setCalendarStep('return');
      return;
    }

    // Selecting return date (same-day allowed: ensure returnHour > pickupHour automatically if needed)
    let nextReturnHour = returnHour;
    if (dateStr === pickupDate && returnHour <= pickupHour) {
      nextReturnHour = Math.min(RENTAL_CONFIG.closeHour, Math.max(pickupHour + 2, 17));
      if (nextReturnHour <= pickupHour) {
        setPickupHour(Math.max(RENTAL_CONFIG.openHour, RENTAL_CONFIG.closeHour - 2));
        nextReturnHour = RENTAL_CONFIG.closeHour;
      }
      setReturnHour(nextReturnHour);
    }
    setReturnDate(dateStr);
  }

  function handleSelectDuration(days: number) {
    const base = pickupDate || today;
    const nextReturn = addDaysToDateString(base, days);
    let nextPickupHour = pickupHour;
    let nextReturnHour = returnHour;
    if (days === 0 && nextReturnHour <= nextPickupHour) {
      nextPickupHour = Math.min(nextPickupHour, 18);
      nextReturnHour = Math.min(RENTAL_CONFIG.closeHour, Math.max(nextPickupHour + 2, 17));
      setPickupHour(nextPickupHour);
      setReturnHour(nextReturnHour);
    }
    setPickupDate(base);
    setReturnDate(nextReturn);
    setError(null);
  }

  function applyQuick(next: RentalPeriod) {
    setPickupDate(next.pickupDate);
    setPickupHour(next.pickupHour);
    setReturnDate(next.returnDate);
    setReturnHour(next.returnHour);
    setCalendarStep(null);
    setError(null);
    onApply(next);
  }

  function commitCurrent() {
    const check = validateRentalPeriod(pickupDate, pickupHour, returnDate, returnHour, today);
    if (!check.valid) {
      setError(check.error ?? 'Periode sewa tidak valid.');
      return;
    }
    setError(null);
    setCalendarStep(null);
    onApply({ pickupDate, pickupHour, returnDate, returnHour });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    commitCurrent();
  }

  const tomorrow = addDaysToDateString(today, 1);
  const dayAfter = addDaysToDateString(today, 2);
  const weekend = getNextWeekendDates(today);
  const isCalendarOpen = calendarStep !== null;

  return (
    <form
      ref={containerRef}
      id={id}
      onSubmit={handleSubmit}
      noValidate
      aria-describedby={`${id}-note`}
      className={`relative rounded-2xl border border-line bg-surface ${compact ? 'p-4' : 'p-4 sm:p-5'}`}
    >
      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(0,0.95fr)] gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)_minmax(0,1.25fr)_minmax(0,0.75fr)_auto] items-end">
        {/* Pickup date button */}
        <div className="grid gap-1.5 min-w-0">
          <span id={`${id}-pickup-lbl`} className="text-[0.83rem] font-semibold text-ink">
            Tanggal ambil
          </span>
          <button
            ref={pickupBtnRef}
            type="button"
            aria-labelledby={`${id}-pickup-lbl`}
            aria-expanded={calendarStep === 'pickup'}
            aria-haspopup="dialog"
            onClick={() => openCalendar('pickup')}
            className={`input-control flex items-center justify-between gap-2 text-left text-sm sm:text-[0.94rem] ${
              calendarStep === 'pickup'
                ? '!border-brand ring-2 ring-brand/25 bg-brand-tint/40'
                : ''
            }`}
          >
            <span className={`truncate num ${pickupDate ? 'font-semibold text-ink' : 'text-muted'}`}>
              {formatButtonDate(pickupDate)}
            </span>
            <CalendarIcon />
          </button>
        </div>

        {/* Pickup hour */}
        <label className="grid gap-1.5 min-w-0">
          <span className="text-[0.83rem] font-semibold text-ink">Jam ambil</span>
          <select
            value={pickupHour}
            onChange={(e) => {
              setPickupHour(Number(e.target.value));
              setError(null);
            }}
            className="input-control text-sm sm:text-[0.94rem] num"
          >
            {HOUR_SLOTS.map((h) => (
              <option key={h} value={h}>
                {formatHourSlot(h)}
              </option>
            ))}
          </select>
        </label>

        {/* Return date button */}
        <div className="grid gap-1.5 min-w-0">
          <span id={`${id}-return-lbl`} className="text-[0.83rem] font-semibold text-ink">
            Tanggal kembali
          </span>
          <button
            ref={returnBtnRef}
            type="button"
            aria-labelledby={`${id}-return-lbl`}
            aria-expanded={calendarStep === 'return'}
            aria-haspopup="dialog"
            onClick={() => openCalendar('return')}
            className={`input-control flex items-center justify-between gap-2 text-left text-sm sm:text-[0.94rem] ${
              calendarStep === 'return'
                ? '!border-brand ring-2 ring-brand/25 bg-brand-tint/40'
                : ''
            }`}
          >
            <span className={`truncate num ${returnDate ? 'font-semibold text-ink' : 'text-muted'}`}>
              {formatButtonDate(returnDate)}
            </span>
            <CalendarIcon />
          </button>
        </div>

        {/* Return hour */}
        <label className="grid gap-1.5 min-w-0">
          <span className="text-[0.83rem] font-semibold text-ink">Jam kembali</span>
          <select
            value={returnHour}
            onChange={(e) => {
              setReturnHour(Number(e.target.value));
              setError(null);
            }}
            className="input-control text-sm sm:text-[0.94rem] num"
          >
            {HOUR_SLOTS.map((h) => (
              <option key={h} value={h}>
                {formatHourSlot(h)}
              </option>
            ))}
          </select>
        </label>

        {/* Action buttons */}
        <div className="col-span-2 lg:col-span-1 flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary flex-1 lg:flex-none whitespace-nowrap">
            {submitLabel}
          </button>
          {onClear && value && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setCalendarStep(null);
                onClear();
              }}
              className="btn btn-plain"
            >
              Hapus
            </button>
          )}
        </div>
      </div>

      {/* Interactive Indonesian range calendar (inline on phones, floating popover on >= sm) */}
      {isCalendarOpen && (
        <DateRangeCalendar
          today={today}
          pickupDate={pickupDate}
          returnDate={returnDate}
          activeStep={calendarStep}
          onSelectDay={handleSelectDay}
          onSelectDuration={handleSelectDuration}
          onApplyAndClose={commitCurrent}
          onClose={() => closeCalendar(true)}
          canApply={Boolean(liveValidation?.valid)}
        />
      )}

      {/* Status + quick one-tap date buttons */}
      <div
        id={`${id}-note`}
        className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3 text-sm"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          {error ? (
            <p role="alert" className="m-0 font-semibold text-danger">
              Perlu diperbaiki: {error}
            </p>
          ) : liveValidation && !liveValidation.valid ? (
            <p role="alert" className="m-0 font-semibold text-danger">
              Perlu diperbaiki: {liveValidation.error}
            </p>
          ) : liveValidation && liveValidation.valid && liveValidation.nights ? (
            <>
              <span className="inline-flex items-center rounded-lg bg-brand-tint px-2.5 py-0.5 font-head text-sm font-bold text-brand num">
                {liveValidation.nights} malam{liveValidation.isSameDay ? ' (hari yang sama)' : ''}
              </span>
              <span className="text-muted text-xs sm:text-sm">
                {formatJakartaDate(pickupDate)} pukul {formatHourSlot(pickupHour)} sampai{' '}
                {formatJakartaDate(returnDate)} pukul {formatHourSlot(returnHour)} WIB. Maks.{' '}
                {RENTAL_CONFIG.maxDays} hari.
              </span>
            </>
          ) : (
            <span className="text-muted text-xs sm:text-sm">
              Klik tombol tanggal atau pilih cepat di samping (06.00 - 20.00 WIB, maks. {RENTAL_CONFIG.maxDays} hari).
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            ref={toggleBtnRef}
            type="button"
            aria-expanded={isCalendarOpen}
            aria-haspopup="dialog"
            onClick={() => {
              if (isCalendarOpen) {
                closeCalendar();
              } else {
                lastTriggerRef.current = 'toggle';
                setCalendarStep('pickup');
                setError(null);
              }
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-brand/35 bg-brand-tint px-3 text-xs font-semibold text-brand hover:bg-brand hover:text-on-brand"
          >
            {isCalendarOpen ? 'Tutup kalender' : 'Buka kalender'}
          </button>
          {!compact && (
            <>
              <button
                type="button"
                onClick={() =>
                  applyQuick({ pickupDate: today, pickupHour: 8, returnDate: today, returnHour: 18 })
                }
                className="inline-flex min-h-[44px] items-center rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
              >
                Hari ini
              </button>
              <button
                type="button"
                onClick={() =>
                  applyQuick({ pickupDate: tomorrow, pickupHour: 8, returnDate: dayAfter, returnHour: 17 })
                }
                className="inline-flex min-h-[44px] items-center rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
              >
                Besok (1 malam)
              </button>
              <button
                type="button"
                onClick={() =>
                  applyQuick({
                    pickupDate: weekend.sat,
                    pickupHour: 8,
                    returnDate: weekend.sun,
                    returnHour: 17,
                  })
                }
                className="inline-flex min-h-[44px] items-center rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
              >
                Sabtu - Minggu
              </button>
            </>
          )}
        </div>
      </div>
    </form>
  );
}
