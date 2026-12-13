import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.8';

const MAX_WEBHOOK_BODY_BYTES = 16384;

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

async function sha512Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-512', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  if (left.length !== right.length || left.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

function parseMidtransWibTime(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed.replace(' ', 'T')}+07:00`;
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

interface MidtransNotification {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_status?: string;
  transaction_id?: string;
  fraud_status?: string;
  payment_type?: string;
  acquirer?: string;
  settlement_time?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BODY_BYTES) {
    return jsonResponse({ error: 'Payload too large' }, 413);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const signatureSecretKey = (Deno.env.get('MIDTRANS_SIGNATURE_KEY') ?? '').trim();
  const serverKey = (Deno.env.get('MIDTRANS_SERVER_KEY') ?? '').trim();
  const isProduction = (Deno.env.get('MIDTRANS_IS_PRODUCTION') ?? 'false').trim().toLowerCase() === 'true';

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing server configuration' }, 500);
  }

  // Strict single-key verification: use MIDTRANS_SIGNATURE_KEY when configured (no dual-key fallback).
  const verifyKey = signatureSecretKey || serverKey;
  if (!verifyKey) {
    console.error('Neither MIDTRANS_SIGNATURE_KEY nor MIDTRANS_SERVER_KEY is configured.');
    return jsonResponse({ error: 'Missing webhook signature key configuration' }, 500);
  }

  let payload: MidtransNotification;
  try {
    const raw = await req.text();
    if (raw.length > MAX_WEBHOOK_BODY_BYTES) {
      return jsonResponse({ error: 'Payload too large' }, 413);
    }
    payload = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const orderIdStr = typeof payload.order_id === 'string' ? payload.order_id.trim() : '';
  const statusCode = payload.status_code !== undefined ? String(payload.status_code).trim() : '';
  const grossAmount = payload.gross_amount !== undefined ? String(payload.gross_amount).trim() : '';
  const incomingSig = typeof payload.signature_key === 'string' ? payload.signature_key.trim() : '';
  const txStatus = typeof payload.transaction_status === 'string' ? payload.transaction_status.trim() : '';
  const txId = typeof payload.transaction_id === 'string' ? payload.transaction_id.trim() : orderIdStr;

  if (!orderIdStr || !statusCode || !grossAmount || !incomingSig || !txStatus) {
    return jsonResponse({ error: 'Missing required notification fields' }, 400);
  }

  const expectedSig = await sha512Hex(`${orderIdStr}${statusCode}${grossAmount}${verifyKey}`);
  const sigValid = constantTimeEqualHex(expectedSig, incomingSig);

  if (!sigValid) {
    console.warn('Invalid Midtrans webhook signature for order_id:', orderIdStr);
    return jsonResponse({ error: 'Invalid signature' }, 401);
  }

  // Acknowledge Midtrans dashboard "Test notification" probes after signature verification.
  if (orderIdStr.startsWith('payment_notif_test_')) {
    return jsonResponse({ ok: true, test: true });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Look up order by gateway_order_id first, then by order_number.
  let targetOrder: { id: string; order_number: string; amount_due_now: number; status: string } | null = null;

  const { data: paymentRow } = await supabaseAdmin
    .from('payments')
    .select('order_id')
    .eq('gateway_order_id', orderIdStr)
    .maybeSingle();

  if (paymentRow?.order_id) {
    const { data: byId } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, amount_due_now, status')
      .eq('id', paymentRow.order_id)
      .maybeSingle();
    targetOrder = byId;
  }

  if (!targetOrder) {
    const { data: byNum } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, amount_due_now, status')
      .eq('order_number', orderIdStr)
      .maybeSingle();
    targetOrder = byNum;
  }

  if (!targetOrder) {
    console.warn('Webhook received for unknown order_id:', orderIdStr);
    return jsonResponse({ error: 'Order not found' }, 404);
  }

  const parsedAmount = Number(grossAmount);
  if (!Number.isFinite(parsedAmount) || Math.round(parsedAmount) !== targetOrder.amount_due_now) {
    console.warn('Webhook gross_amount mismatch:', {
      orderId: orderIdStr,
      expected: targetOrder.amount_due_now,
      received: grossAmount,
    });
    return jsonResponse({ error: 'Amount mismatch' }, 400);
  }

  const providerName = isProduction ? 'midtrans' : 'midtrans_sandbox';

  if (
    txStatus === 'settlement' ||
    (txStatus === 'capture' && payload.fraud_status !== 'deny' && payload.fraud_status !== 'challenge')
  ) {
    const { data: result, error: rpcErr } = await supabaseAdmin.rpc('confirm_gateway_payment', {
      p_order_id: targetOrder.id,
      p_provider: providerName,
      p_reference: txId || orderIdStr,
      p_amount: Math.round(parsedAmount),
      p_gateway_order_id: orderIdStr,
      p_acquirer: typeof payload.acquirer === 'string' ? payload.acquirer : null,
      p_paid_at: parseMidtransWibTime(payload.settlement_time),
    });

    if (rpcErr) {
      console.error('confirm_gateway_payment RPC error:', rpcErr.message);
      return jsonResponse({ error: 'Failed to confirm payment' }, 500);
    }

    return jsonResponse({ ok: true, result });
  }

  if (txStatus === 'expire') {
    const { data: result, error: rpcErr } = await supabaseAdmin.rpc('mark_gateway_payment_terminal', {
      p_order_id: targetOrder.id,
      p_payment_status: 'expired',
      p_order_status: 'expired',
      p_reference: txId || null,
    });
    if (rpcErr) {
      console.error('mark_gateway_payment_terminal error:', rpcErr.message);
      return jsonResponse({ error: 'Failed to update expired order' }, 500);
    }
    return jsonResponse({ ok: true, result });
  }

  if (txStatus === 'cancel' || txStatus === 'deny' || txStatus === 'failure') {
    const { data: result, error: rpcErr } = await supabaseAdmin.rpc('mark_gateway_payment_terminal', {
      p_order_id: targetOrder.id,
      p_payment_status: 'failed',
      p_order_status: 'cancelled',
      p_reference: txId || null,
    });
    if (rpcErr) {
      console.error('mark_gateway_payment_terminal error:', rpcErr.message);
      return jsonResponse({ error: 'Failed to update cancelled order' }, 500);
    }
    return jsonResponse({ ok: true, result });
  }

  // pending / authorize / challenge -> acknowledge cleanly without changing order to paid
  return jsonResponse({ ok: true, status: txStatus });
});
