'use client';

import { useState } from 'react';

const STEPS = [
  {
    num: 1,
    title: 'Pilih tanggal',
    note: 'Tentukan tanggal ambil dan kembali untuk cek sisa stok.',
  },
  {
    num: 2,
    title: 'Pilih barang',
    note: 'Tambahkan perlengkapan, varian, dan jumlah ke keranjang.',
  },
  {
    num: 3,
    title: 'Ambil / antar',
    note: 'Ambil gratis di Basecamp Pasir Koja, atau diantar maks. 25 km.',
  },
  {
    num: 4,
    title: 'Bayar QRIS',
    note: 'Bayar DP 50% atau lunas via QRIS, pesanan langsung tercatat.',
  },
] as const;

/* Checkmark glyph marks completed steps in the stepper (R-04). */
function CheckGlyph() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="h-4 w-4 sm:h-5 sm:w-5"
    >
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RentalStepper() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = STEPS[activeIndex];

  return (
    <div className="mx-auto max-w-[680px]">
      <ol className="m-0 grid list-none grid-cols-4 p-0">
        {STEPS.map((step, idx) => {
          const isCompleted = idx < activeIndex;
          const isActive = idx === activeIndex;
          const leftFilled = idx <= activeIndex;
          const rightFilled = idx < activeIndex;
          const offsetClassLeft = isActive
            ? 'right-[calc(50%+29px)] sm:right-[calc(50%+36px)]'
            : 'right-[calc(50%+27px)] sm:right-[calc(50%+34px)]';
          const offsetClassRight = isActive
            ? 'left-[calc(50%+29px)] sm:left-[calc(50%+36px)]'
            : 'left-[calc(50%+27px)] sm:left-[calc(50%+34px)]';

          return (
            <li key={step.num} className="min-w-0">
              <button
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-current={isActive ? 'step' : undefined}
                aria-label={`Langkah ${step.num}: ${step.title}`}
                className="group flex w-full flex-col items-center bg-transparent p-0 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand rounded-xl"
              >
                <span className="relative flex h-12 sm:h-14 w-full items-center justify-center">
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 ${offsetClassLeft} top-1/2 h-[3px] -translate-y-1/2 rounded-r-full transition-colors ${
                        leftFilled ? 'bg-brand' : 'bg-line-strong/30'
                      }`}
                    />
                  )}
                  {idx < STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`absolute ${offsetClassRight} right-0 top-1/2 h-[3px] -translate-y-1/2 rounded-l-full transition-colors ${
                        rightFilled ? 'bg-brand' : 'bg-line-strong/30'
                      }`}
                    />
                  )}

                  <span
                    className={`relative z-10 inline-flex items-center justify-center rounded-full font-head text-sm sm:text-base font-bold num transition-colors ${
                      isCompleted
                        ? 'h-11 w-11 sm:h-[52px] sm:w-[52px] bg-brand text-on-brand group-hover:bg-brand-hover'
                        : isActive
                          ? 'h-12 w-12 sm:h-[56px] sm:w-[56px] border-[3px] border-brand bg-surface text-brand'
                          : 'h-11 w-11 sm:h-[52px] sm:w-[52px] bg-line-strong/25 text-ink/80 group-hover:bg-line-strong/35'
                    }`}
                  >
                    {isCompleted ? <CheckGlyph /> : step.num}
                  </span>
                </span>

                <span
                  className={`mt-2.5 px-1 text-[0.76rem] sm:text-[0.94rem] leading-tight transition-colors ${
                    isActive
                      ? 'font-semibold text-ink'
                      : 'font-medium text-muted group-hover:text-ink'
                  }`}
                >
                  {step.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <p
        aria-live="polite"
        className="mt-6 mb-0 text-center text-sm text-muted"
      >
        {current.note}
      </p>
    </div>
  );
}
