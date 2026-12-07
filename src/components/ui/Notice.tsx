import type { ReactNode } from 'react';
import type { OrderStatus, PaymentPlan } from '@/types/domain';

type NoticeTone = 'warn' | 'ok' | 'err';

export function Notice({
  tone = 'warn',
  role,
  children,
  className = '',
}: {
  tone?: NoticeTone;
  role?: 'status' | 'alert';
  children: ReactNode;
  className?: string;
}) {
  const toneClasses: Record<NoticeTone, string> = {
    warn: 'bg-warn-bg text-warn-ink',
    ok: 'bg-surface-2 text-ink border border-line',
    err: 'bg-surface-2 text-danger border border-danger/40',
  };
  const glyph = tone === 'ok' ? '✓' : '!';
  const glyphColor = tone === 'ok' ? 'text-ok border-ok' : 'border-current';

  return (
    <div
      role={role ?? (tone === 'err' ? 'alert' : 'status')}
      className={`grid grid-cols-[auto_1fr] items-start gap-3 rounded-xl px-4 py-3.5 text-sm ${toneClasses[tone]} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 grid h-[22px] w-[22px] place-items-center rounded-full border-2 text-xs font-bold leading-none ${glyphColor}`}
      >
        {glyph}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function StatusBadge({
  status,
  paymentPlan,
}: {
  status: OrderStatus;
  paymentPlan?: PaymentPlan;
}) {
  if (status === 'paid') {
    const label = paymentPlan === 'deposit' ? 'Dibayar (DP)' : paymentPlan === 'full' ? 'Dibayar (Lunas)' : 'Dibayar';
    return (
      <span className="inline-flex items-center rounded-full border-[1.5px] border-ok px-2.5 py-0.5 text-[0.8rem] font-bold text-ok whitespace-nowrap">
        {label}
      </span>
    );
  }
  if (status === 'pending_payment') {
    return (
      <span className="inline-flex items-center rounded-full border-[1.5px] border-warn-ink px-2.5 py-0.5 text-[0.8rem] font-bold text-warn-ink whitespace-nowrap">
        Menunggu pembayaran
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center rounded-full border-[1.5px] border-danger px-2.5 py-0.5 text-[0.8rem] font-bold text-danger whitespace-nowrap">
        Dibatalkan
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border-[1.5px] border-muted px-2.5 py-0.5 text-[0.8rem] font-bold text-muted whitespace-nowrap">
      Kedaluwarsa
    </span>
  );
}

export function StockIndicator({
  available,
  hasDates,
  isSale,
}: {
  available: number;
  hasDates: boolean;
  isSale?: boolean;
}) {
  if (available <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[0.85rem] font-semibold text-danger">
        <span aria-hidden="true" className="status-dot inline-block h-[2px] w-2.5 bg-current" />
        {isSale || !hasDates ? 'Stok habis' : 'Habis untuk tanggal ini'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.85rem] font-semibold text-ok">
      <span aria-hidden="true" className="status-dot inline-block h-2 w-2 rounded-full bg-current" />
      {hasDates || isSale ? `Tersedia ${available}` : `Stok ${available}`}
    </span>
  );
}

export function LoadingNotice({ message }: { message: string }) {
  return (
    <p role="status" className="flex items-center gap-2.5 text-sm text-muted">
      <span
        aria-hidden="true"
        className="spin-once-loader inline-block h-[18px] w-[18px] rounded-full border-[3px] border-line border-t-brand"
      />
      {message}
    </p>
  );
}

export function EmptyOrErrorState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-2 rounded-xl border border-line bg-surface px-5 py-10 text-center">
      <h2 className="font-body text-lg font-bold m-0">{title}</h2>
      <p className="max-w-[44ch] text-sm text-muted m-0">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
