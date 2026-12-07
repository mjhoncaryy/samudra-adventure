'use client';

import { useMemo, useState } from 'react';
import { RENTAL_CONFIG } from '@/lib/rental/config';
import {
  addDaysToDateString,
  formatJakartaDate,
  getCalendarDaysDiff,
} from '@/lib/rental/nights';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

const DURATION_OPTIONS = [
  { days: 0, label: 'Hari sama (1 mlm)' },
  { days: 1, label: '1 malam' },
  { days: 2, label: '2 malam' },
  { days: 3, label: '3 malam' },
  { days: 5, label: '5 malam' },
] as const;

function parseYearMonth(dateStr: string): { year: number; month: number } {
  const [y, m] = dateStr.split('-').map(Number);
  return { year: y || 2026, month: (m || 1) - 1 };
}

function toDateStr(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export type CalendarStep = 'pickup' | 'return';

interface DateRangeCalendarProps {
  today: string;
  pickupDate: string;
  returnDate: string;
  activeStep: CalendarStep;
  onSelectDay: (dateStr: string) => void;
  onSelectDuration: (days: number) => void;
  onApplyAndClose: () => void;
  onClose: () => void;
  canApply: boolean;
}

export function DateRangeCalendar({
  today,
  pickupDate,
  returnDate,
  activeStep,
  onSelectDay,
  onSelectDuration,
  onApplyAndClose,
  onClose,
  canApply,
}: DateRangeCalendarProps) {
  const initialAnchor = activeStep === 'return' && returnDate ? returnDate : pickupDate || today;
  const initialYM = parseYearMonth(initialAnchor);
  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);
  const [hoverDate, setHoverDate] = useState<string | null>(null);

  const todayYM = parseYearMonth(today);
  const canGoPrev =
    viewYear > todayYM.year || (viewYear === todayYM.year && viewMonth > todayYM.month);

  const maxReturnDate = pickupDate
    ? addDaysToDateString(pickupDate, RENTAL_CONFIG.maxDays)
    : null;

  const cells = useMemo(() => {
    const firstDayUtc = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = (firstDayUtc + 6) % 7; // 0=Mon..6=Sun
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

    const list: Array<{ dateStr: string; day: number } | null> = [];
    for (let i = 0; i < mondayOffset; i += 1) list.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      list.push({ dateStr: toDateStr(viewYear, viewMonth, day), day });
    }
    return list;
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  }

  const effectivePreviewEnd =
    activeStep === 'return' &&
    pickupDate &&
    hoverDate &&
    hoverDate >= pickupDate &&
    (!maxReturnDate || hoverDate <= maxReturnDate)
      ? hoverDate
      : returnDate;

  const selectedDaysDiff =
    pickupDate && returnDate && returnDate >= pickupDate
      ? getCalendarDaysDiff(pickupDate, returnDate)
      : null;

  return (
    <div
      role="dialog"
      aria-label="Kalender pilih tanggal sewa"
      className="mt-3 w-full sm:absolute sm:left-0 sm:top-[calc(100%+8px)] sm:mt-0 sm:w-[368px] sm:max-w-[calc(100vw-2rem)] z-40 rounded-2xl border border-line bg-surface p-3.5 sm:p-4 text-ink"
      style={{ boxShadow: 'var(--shadow)' }}
    >
      {/* Active instruction header */}
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2.5">
        <p className="m-0 text-xs font-bold text-brand">
          {activeStep === 'pickup'
            ? '1. Klik tanggal ambil'
            : selectedDaysDiff !== null
              ? 'Rentang siap: klik Terapkan atau ubah'
              : `2. Klik tanggal kembali (maks. ${RENTAL_CONFIG.maxDays} hari)`}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup kalender"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg px-2.5 text-xs font-semibold text-muted hover:bg-surface-2 hover:text-ink"
        >
          Tutup
        </button>
      </div>

      {/* Month switcher */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!canGoPrev}
          onClick={() => shiftMonth(-1)}
          aria-label="Bulan sebelumnya"
          className="grid h-11 w-11 place-items-center rounded-lg border border-line bg-surface text-base font-bold text-ink hover:border-brand hover:bg-brand-tint disabled:opacity-35"
        >
          ‹
        </button>
        <strong className="font-head text-base font-bold text-ink">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </strong>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Bulan berikutnya"
          className="grid h-11 w-11 place-items-center rounded-lg border border-line bg-surface text-base font-bold text-ink hover:border-brand hover:bg-brand-tint"
        >
          ›
        </button>
      </div>

      {/* Weekday headers */}
      <div className="mb-1 grid grid-cols-7 text-center text-[0.72rem] font-bold text-muted">
        {WEEKDAYS.map((wd) => (
          <span key={wd} className="py-1">
            {wd}
          </span>
        ))}
      </div>

      {/* Day cells (min 40-44px tactile targets) */}
      <div
        className="grid grid-cols-7 gap-y-1"
        onMouseLeave={() => setHoverDate(null)}
      >
        {cells.map((cell, idx) => {
          if (!cell) {
            return <span key={`empty-${idx}`} aria-hidden="true" />;
          }
          const { dateStr, day } = cell;
          const isPast = dateStr < today;
          const isBeyondMax =
            activeStep === 'return' && maxReturnDate !== null && dateStr > maxReturnDate;
          const disabled = isPast || isBeyondMax;

          const isStart = dateStr === pickupDate;
          const isEnd = dateStr === returnDate;
          const isToday = dateStr === today;
          const isInRange =
            Boolean(pickupDate) &&
            Boolean(effectivePreviewEnd) &&
            dateStr > pickupDate &&
            dateStr < effectivePreviewEnd;
          const isHoverEnd =
            activeStep === 'return' &&
            dateStr === effectivePreviewEnd &&
            dateStr !== returnDate &&
            dateStr >= pickupDate;

          let stateClass =
            'text-ink hover:bg-brand-tint hover:text-brand rounded-lg';
          if (disabled) {
            stateClass = 'text-muted opacity-35 rounded-lg';
          } else if (isStart || isEnd) {
            stateClass = 'bg-brand text-on-brand font-bold rounded-lg';
          } else if (isInRange) {
            stateClass = 'bg-brand-tint text-brand font-semibold rounded-none';
          } else if (isHoverEnd) {
            stateClass =
              'bg-brand-tint text-brand font-bold ring-1 ring-inset ring-brand rounded-lg';
          }

          return (
            <button
              key={dateStr}
              type="button"
              disabled={disabled}
              onClick={() => onSelectDay(dateStr)}
              onMouseEnter={() => {
                if (!disabled) setHoverDate(dateStr);
              }}
              aria-label={`${formatJakartaDate(dateStr)}${isStart ? ', tanggal ambil dipilih' : ''}${isEnd ? ', tanggal kembali dipilih' : ''}${isToday ? ', hari ini' : ''}`}
              aria-pressed={isStart || isEnd}
              className={`relative grid h-11 w-full place-items-center text-sm num ${stateClass}`}
            >
              <span>{day}</span>
              {isToday && !isStart && !isEnd && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 h-1 w-1 rounded-full bg-brand"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Quick duration picker once pickup date is set */}
      {pickupDate && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="m-0 mb-1.5 text-[0.72rem] font-bold text-muted">
            Atur cepat lama sewa dari {formatJakartaDate(pickupDate, false)}:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {DURATION_OPTIONS.map((opt) => {
              const isActive = selectedDaysDiff === opt.days;
              return (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => onSelectDuration(opt.days)}
                  aria-pressed={isActive}
                  className={`inline-flex min-h-[44px] items-center rounded-lg border px-2.5 text-xs font-semibold ${
                    isActive
                      ? 'border-brand bg-brand text-on-brand'
                      : 'border-line bg-surface-2 text-ink hover:border-brand hover:text-brand'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Footer confirmation bar */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <span className="text-xs text-muted">
          {selectedDaysDiff !== null ? (
            <>
              <strong className="text-ink num">{Math.max(selectedDaysDiff, 1)} malam</strong>
              {selectedDaysDiff === 0 ? ' (hari sama)' : ''}
            </>
          ) : (
            'Sewa hari sama = 1 malam'
          )}
        </span>
        <button
          type="button"
          disabled={!canApply}
          onClick={onApplyAndClose}
          className="btn btn-primary btn-sm"
        >
          Terapkan
        </button>
      </div>
    </div>
  );
}
