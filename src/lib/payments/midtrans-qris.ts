import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { PaymentError, type PaymentProvider, type QrisPaymentResult } from './types';

interface EdgeErrorBody {
  code?: string;
  error?: string;
  status?: string;
}

async function parseInvokeError(error: unknown): Promise<PaymentError> {
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      const body = (await ctx.json().catch(() => null)) as EdgeErrorBody | null;
      if (body?.error) {
        return new PaymentError(body.error, {
          expired: body.code === 'ORDER_EXPIRED' || body.status === 'expired',
          cancelled: body.code === 'PAYMENT_FAILED' || body.status === 'failed',
          code: body.code,
        });
      }
    }
  }
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'Gagal menghubungi layanan pembayaran QRIS. Coba lagi.';
  return new PaymentError(message);
}

async function invokeQrisFunction(
  supabase: SupabaseClient<Database>,
  orderId: string,
  mode: 'create' | 'sync',
): Promise<QrisPaymentResult> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers: Record<string, string> = {};
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const { data, error } = await supabase.functions.invoke<QrisPaymentResult>('create-qris-payment', {
    body: { orderId, mode },
    headers,
  });

  if (error) {
    throw await parseInvokeError(error);
  }

  if (!data || !data.status) {
    throw new PaymentError('Respons layanan pembayaran QRIS tidak valid. Coba lagi.');
  }

  return data;
}

/**
 * Midtrans Core API QRIS payment provider backed by the `create-qris-payment` Edge Function.
 * Keeps MIDTRANS_SERVER_KEY strictly on the server; settlement is finalized by `midtrans-webhook`
 * or verified server-to-server via `syncStatus`.
 */
export function createMidtransQrisPaymentProvider(
  supabase: SupabaseClient<Database>,
): PaymentProvider {
  return {
    createQris(orderId: string) {
      return invokeQrisFunction(supabase, orderId, 'create');
    },
    syncStatus(orderId: string) {
      return invokeQrisFunction(supabase, orderId, 'sync');
    },
  };
}
