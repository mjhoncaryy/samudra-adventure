'use client';

import { useRef } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';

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

/* Animated checkmark stroke inspired by ReactBits Stepper CheckIcon. */
function AnimatedCheck({
  active,
  delay,
  instant,
}: {
  active: boolean;
  delay: number;
  instant: boolean;
}) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="h-4 w-4 sm:h-5 sm:w-5"
    >
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: instant ? 1 : 0 }}
        animate={{ pathLength: active || instant ? 1 : 0 }}
        transition={{
          delay: instant ? 0 : delay,
          duration: instant ? 0 : 0.3,
          ease: 'easeOut',
        }}
      />
    </svg>
  );
}

export function RentalStepper() {
  const prefersReduced = useReducedMotion() ?? false;
  const listRef = useRef<HTMLOListElement>(null);
  const inView = useInView(listRef, { once: true, amount: 0.2 });
  const active = inView || prefersReduced;

  return (
    <div className="mx-auto max-w-[780px]">
      <ol ref={listRef} className="m-0 grid list-none grid-cols-4 p-0">
        {STEPS.map((step, idx) => {
          const stepDelay = idx * 0.14;
          return (
            <li key={step.num} className="min-w-0 flex flex-col items-center text-center">
              <div className="relative flex h-12 sm:h-14 w-full items-center justify-center">
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-[calc(50%+27px)] sm:right-[calc(50%+34px)] top-1/2 h-[3px] -translate-y-1/2 overflow-hidden bg-line-strong/25"
                  >
                    <motion.span
                      className="block h-full w-full origin-left bg-brand"
                      initial={{ scaleX: prefersReduced ? 1 : 0 }}
                      animate={{ scaleX: active ? 1 : 0 }}
                      transition={{
                        delay: prefersReduced ? 0 : (idx - 1) * 0.14 + 0.08,
                        duration: prefersReduced ? 0 : 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                  </span>
                )}

                {idx < STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[calc(50%+27px)] sm:left-[calc(50%+34px)] right-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden bg-line-strong/25"
                  >
                    <motion.span
                      className="block h-full w-full origin-left bg-brand"
                      initial={{ scaleX: prefersReduced ? 1 : 0 }}
                      animate={{ scaleX: active ? 1 : 0 }}
                      transition={{
                        delay: prefersReduced ? 0 : stepDelay + 0.08,
                        duration: prefersReduced ? 0 : 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                  </span>
                )}

                <motion.span
                  initial={prefersReduced ? false : { scale: 0.85, opacity: 0.6 }}
                  animate={active ? { scale: 1, opacity: 1 } : { scale: 0.85, opacity: 0.6 }}
                  transition={{
                    delay: prefersReduced ? 0 : stepDelay,
                    type: 'spring',
                    stiffness: 360,
                    damping: 24,
                  }}
                  className="relative z-10 inline-flex h-11 w-11 sm:h-[52px] sm:w-[52px] items-center justify-center rounded-full bg-brand text-on-brand"
                >
                  <AnimatedCheck
                    active={active}
                    delay={stepDelay + 0.08}
                    instant={prefersReduced}
                  />
                </motion.span>
              </div>

              <span className="mt-2.5 px-1 text-[0.76rem] sm:text-[0.95rem] font-semibold leading-tight text-ink">
                {step.title}
              </span>
              <span className="hidden sm:block mt-1.5 max-w-[18ch] px-1 text-xs leading-relaxed text-muted">
                {step.note}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Readable compact captions on narrow mobile without requiring clicks */}
      <dl className="m-0 mt-5 grid gap-2 border-t border-line pt-4 text-xs sm:hidden">
        {STEPS.map((step) => (
          <div key={step.num} className="grid grid-cols-[1.5rem_1fr] gap-2">
            <dt className="font-head font-bold text-brand num">0{step.num}</dt>
            <dd className="m-0 text-muted leading-relaxed">
              <strong className="text-ink">{step.title}.</strong> {step.note}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
