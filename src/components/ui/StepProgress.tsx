import Link from 'next/link';

interface StepProgressProps {
  current: 1 | 2 | 3;
}

const STEPS = [
  { num: 1, label: 'Keranjang', href: '/cart' },
  { num: 2, label: 'Pengambilan & bayar', href: '/checkout' },
  { num: 3, label: 'Pembayaran', href: null },
] as const;

export function StepProgress({ current }: StepProgressProps) {
  return (
    <ol
      aria-label="Langkah pemesanan"
      className="m-0 mb-5 flex flex-wrap items-center list-none gap-y-2 gap-x-2 p-0 text-sm"
    >
      {STEPS.map((step, idx) => {
        const isDone = step.num < current;
        const isCurrent = step.num === current;
        const content = (
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold num ${
                isDone
                  ? 'bg-ok text-white'
                  : isCurrent
                    ? 'bg-brand text-on-brand'
                    : 'border border-line-strong bg-surface text-muted'
              }`}
            >
              {isDone ? '✓' : step.num}
            </span>
            <span
              className={
                isCurrent
                  ? 'font-bold text-ink'
                  : isDone
                    ? 'font-semibold text-ink'
                    : 'text-muted'
              }
            >
              {step.label}
            </span>
          </span>
        );

        return (
          <li
            key={step.num}
            aria-current={isCurrent ? 'step' : undefined}
            className="inline-flex items-center gap-2"
          >
            {isDone && step.href ? (
              <Link
                href={step.href}
                className="inline-flex min-h-[44px] items-center rounded-lg px-1.5 no-underline hover:bg-surface-2"
              >
                {content}
              </Link>
            ) : (
              <span className="inline-flex min-h-[44px] items-center px-1.5">{content}</span>
            )}
            {idx < STEPS.length - 1 && (
              <span aria-hidden="true" className="h-[1.5px] w-5 sm:w-8 bg-line-strong/50" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
