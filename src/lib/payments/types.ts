import type { PaymentMethod } from '@/types/domain';

export type { PaymentMethod };

export class PaymentError extends Error {
  expired?: boolean;
  cancelled?: boolean;
  code?: string;

  constructor(message: string, options?: { expired?: boolean; cancelled?: boolean; code?: string }) {
    super(message);
    this.name = 'PaymentError';
    this.expired = options?.expired;
    this.cancelled = options?.cancelled;
    this.code = options?.code;
  }
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  qris: 'QRIS',
  bank_transfer: 'Transfer bank',
  ewallet: 'E-wallet',
};

export function formatPaymentProviderLabel(provider: string): string {
  if (provider === 'midtrans') return 'Midtrans';
  if (provider === 'midtrans_sandbox') return 'Midtrans Sandbox';
  if (provider === 'dummy') return 'Demo';
  return provider;
}

export interface QrisPaymentResult {
  status: 'paid' | 'pending' | 'expired' | 'failed';
  orderId: string;
  provider?: string;
  reference?: string | null;
  gatewayOrderId?: string | null;
  qrUrl?: string | null;
  qrString?: string | null;
  acquirer?: string | null;
  amount?: number;
  expiresAt?: string;
  isSandbox: boolean;
  error?: string;
}

export interface PaymentProvider {
  createQris(orderId: string): Promise<QrisPaymentResult>;
  syncStatus(orderId: string): Promise<QrisPaymentResult>;
}
