import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.8';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function formatJakartaOrderTime(date: Date): string {
  const jakarta = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${jakarta.getUTCFullYear()}-${pad(jakarta.getUTCMonth() + 1)}-${pad(jakarta.getUTCDate())} ${pad(jakarta.getUTCHours())}:${pad(jakarta.getUTCMinutes())}:${pad(jakarta.getUTCSeconds())} +0700`;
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

interface MidtransAction {
  name?: string;
  method?: string;
  url?: string;
}

interface MidtransChargeResponse {
  status_code?: string;
  status_message?: string;
  transaction_id?: string;
  order_id?: string;
  gross_amount?: string;
  transaction_status?: string;
  fraud_status?: string;
  acquirer?: string;
  qr_string?: string;
  expiry_time?: string;
  settlement_time?: string;
  actions?: MidtransAction[];
  validation_messages?: string[];
}

function extractQrUrl(actions?: MidtransAction[]): string | null {
  if (!Array.isArray(actions)) return null;
  const v1 = actions.find((a) => a.name === 'generate-qr-code' && typeof a.url === 'string');
  if (v1?.url) return v1.url;
  const v2 = actions.find((a) => a.name === 'generate-qr-code-v2' && typeof a.url === 'string');
  return v2?.url ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ code: 'METHOD_NOT_ALLOWED', error: 'Metode tidak diizinkan.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const midtransServerKey = (Deno.env.get('MIDTRANS_SERVER_KEY') ?? '').trim();
  const isProduction = (Deno.env.get('MIDTRANS_IS_PRODUCTION') ?? 'false').trim().toLowerCase() === 'true';
  const isSandbox = !isProduction;

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ code: 'SERVER_CONFIG', error: 'Konfigurasi server Supabase belum lengkap.' }, 500);
  }
  if (!midtransServerKey) {
    return jsonResponse({ code: 'GATEWAY_CONFIG', error: 'MIDTRANS_SERVER_KEY belum diatur di Edge Function Secrets.' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return jsonResponse({ code: 'UNAUTHENTICATED', error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' }, 401);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token);

  if (authError || !user) {
    return jsonResponse({ code: 'UNAUTHENTICATED', error: 'Sesi tidak valid. Silakan masuk kembali.' }, 401);
  }

  let body: { orderId?: string; mode?: 'create' | 'sync' };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ code: 'INVALID_BODY', error: 'Format permintaan tidak valid.' }, 400);
  }

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const mode = body.mode === 'sync' ? 'sync' : 'create';

  if (!UUID_RE.test(orderId)) {
    return jsonResponse({ code: 'INVALID_ORDER', error: 'ID pesanan tidak valid.' }, 400);
  }

  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .select('id, order_number, user_id, status, payment_plan, amount_due_now, customer_name, customer_phone, expires_at')
    .eq('id', orderId)
    .maybeSingle();

  if (orderError) {
    return jsonResponse({ code: 'DB_ERROR', error: 'Gagal membaca data pesanan.' }, 500);
  }

  if (!order || order.user_id !== user.id) {
    return jsonResponse({ code: 'ORDER_NOT_FOUND', error: 'Pesanan tidak ditemukan atau bukan milik akun Anda.' }, 404);
  }

  if (order.status === 'paid') {
    return jsonResponse({ status: 'paid', orderId: order.id, isSandbox });
  }

  if (order.status === 'expired') {
    return jsonResponse(
      { code: 'ORDER_EXPIRED', status: 'expired', error: 'Waktu pembayaran 15 menit sudah habis.', isSandbox },
      409,
    );
  }

  if (order.status !== 'pending_payment') {
    return jsonResponse(
      { code: 'ORDER_NOT_PAYABLE', status: 'failed', error: 'Pesanan ini tidak dapat dibayar.', isSandbox },
      409,
    );
  }

  const { data: existingPayment } = await supabaseAdmin
    .from('payments')
    .select('id, provider, method, amount, status, reference, gateway_order_id, qr_url, qr_string, acquirer, expires_at')
    .eq('order_id', order.id)
    .maybeSingle();

  const midtransBaseUrl = isProduction
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';
  const basicAuth = `Basic ${btoa(`${midtransServerKey}:`)}`;
  const providerName = isProduction ? 'midtrans' : 'midtrans_sandbox';

  async function syncFromMidtrans(gatewayOrderId: string): Promise<Response> {
    const statusRes = await fetch(`${midtransBaseUrl}/v2/${encodeURIComponent(gatewayOrderId)}/status`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: basicAuth,
      },
    });
    const statusData = (await statusRes.json().catch(() => ({}))) as MidtransChargeResponse;
    const txStatus = statusData.transaction_status;

    if (txStatus === 'settlement' || (txStatus === 'capture' && statusData.fraud_status !== 'deny' && statusData.fraud_status !== 'challenge')) {
      const settledAmount = Math.round(Number(statusData.gross_amount ?? order!.amount_due_now));
      if (settledAmount !== order!.amount_due_now) {
        return jsonResponse({ code: 'AMOUNT_MISMATCH', error: 'Nominal dari payment gateway tidak cocok.' }, 409);
      }

      const { error: confirmErr } = await supabaseAdmin.rpc('confirm_gateway_payment', {
        p_order_id: order!.id,
        p_provider: providerName,
        p_reference: statusData.transaction_id || existingPayment?.reference || gatewayOrderId,
        p_amount: settledAmount,
        p_gateway_order_id: gatewayOrderId,
        p_acquirer: statusData.acquirer ?? existingPayment?.acquirer ?? 'gopay',
        p_paid_at: parseMidtransWibTime(statusData.settlement_time),
      });

      if (confirmErr) {
        console.error('confirm_gateway_payment failed:', confirmErr.message);
        return jsonResponse({ code: 'CONFIRM_ERROR', error: 'Gagal mencatat pembayaran yang sudah berhasil.' }, 500);
      }

      return jsonResponse({ status: 'paid', orderId: order!.id, isSandbox });
    }

    if (txStatus === 'expire') {
      await supabaseAdmin.rpc('mark_gateway_payment_terminal', {
        p_order_id: order!.id,
        p_payment_status: 'expired',
        p_order_status: 'expired',
        p_reference: statusData.transaction_id ?? null,
      });
      return jsonResponse({
        status: 'expired',
        code: 'ORDER_EXPIRED',
        error: 'Waktu pembayaran QRIS sudah habis.',
        isSandbox,
      });
    }

    if (txStatus === 'cancel' || txStatus === 'deny' || txStatus === 'failure') {
      await supabaseAdmin.rpc('mark_gateway_payment_terminal', {
        p_order_id: order!.id,
        p_payment_status: 'failed',
        p_order_status: 'cancelled',
        p_reference: statusData.transaction_id ?? null,
      });
      return jsonResponse({
        status: 'failed',
        code: 'PAYMENT_FAILED',
        error: 'Pembayaran QRIS dibatalkan atau ditolak.',
        isSandbox,
      });
    }

    return jsonResponse({
      status: 'pending',
      orderId: order!.id,
      provider: existingPayment?.provider ?? providerName,
      reference: existingPayment?.reference ?? statusData.transaction_id ?? null,
      gatewayOrderId,
      qrUrl: existingPayment?.qr_url ?? null,
      qrString: existingPayment?.qr_string ?? null,
      acquirer: existingPayment?.acquirer ?? statusData.acquirer ?? 'gopay',
      amount: order!.amount_due_now,
      expiresAt: existingPayment?.expires_at ?? order!.expires_at,
      isSandbox,
    });
  }

  if (mode === 'sync') {
    const gatewayOrderId = existingPayment?.gateway_order_id ?? order.order_number;
    if (!existingPayment) {
      const remainingMs = Date.parse(order.expires_at) - Date.now();
      if (remainingMs <= 0) {
        return jsonResponse({ status: 'expired', code: 'ORDER_EXPIRED', error: 'Waktu pembayaran 15 menit sudah habis.', isSandbox });
      }
      return jsonResponse({ status: 'pending', orderId: order.id, amount: order.amount_due_now, expiresAt: order.expires_at, isSandbox });
    }
    return await syncFromMidtrans(gatewayOrderId);
  }

  // mode === 'create'
  const nowMs = Date.now();
  const orderExpiresMs = Date.parse(order.expires_at);
  const remainingSeconds = Math.floor((orderExpiresMs - nowMs) / 1000);

  if (remainingSeconds <= 0) {
    // Check once if user actually already paid right before timeout
    if (existingPayment?.gateway_order_id) {
      return await syncFromMidtrans(existingPayment.gateway_order_id);
    }
    return jsonResponse(
      { code: 'ORDER_EXPIRED', status: 'expired', error: 'Waktu pembayaran 15 menit sudah habis. Stok telah dilepas kembali.', isSandbox },
      409,
    );
  }

  // Reuse cached pending QRIS so page refreshes never duplicate Midtrans charges
  if (existingPayment?.status === 'succeeded') {
    return jsonResponse({ status: 'paid', orderId: order.id, isSandbox });
  }

  if (
    existingPayment &&
    existingPayment.status === 'pending' &&
    existingPayment.provider === providerName &&
    (existingPayment.qr_url || existingPayment.qr_string) &&
    (!existingPayment.expires_at || Date.parse(existingPayment.expires_at) > nowMs + 5000)
  ) {
    return jsonResponse({
      status: 'pending',
      orderId: order.id,
      provider: existingPayment.provider,
      reference: existingPayment.reference,
      gatewayOrderId: existingPayment.gateway_order_id ?? order.order_number,
      qrUrl: existingPayment.qr_url,
      qrString: existingPayment.qr_string,
      acquirer: existingPayment.acquirer ?? 'gopay',
      amount: existingPayment.amount,
      expiresAt: existingPayment.expires_at ?? order.expires_at,
      isSandbox,
    });
  }

  const expiryMinutes = Math.max(1, Math.min(15, Math.ceil(remainingSeconds / 60)));
  const gatewayOrderId = order.order_number;
  const itemLabel =
    order.payment_plan === 'deposit'
      ? `DP 50% Sewa ${order.order_number}`
      : `Pembayaran ${order.order_number}`;

  const chargePayload = {
    payment_type: 'qris',
    transaction_details: {
      order_id: gatewayOrderId,
      gross_amount: order.amount_due_now,
    },
    qris: {
      acquirer: 'gopay',
    },
    custom_expiry: {
      order_time: formatJakartaOrderTime(new Date(nowMs)),
      expiry_duration: expiryMinutes,
      unit: 'minute',
    },
    item_details: [
      {
        id: order.order_number,
        price: order.amount_due_now,
        quantity: 1,
        name: itemLabel.slice(0, 50),
      },
    ],
    customer_details: {
      first_name: (order.customer_name || 'Pelanggan').slice(0, 50),
      email: user.email ?? undefined,
      phone: order.customer_phone,
    },
  };

  let chargeRes: Response;
  try {
    chargeRes = await fetch(`${midtransBaseUrl}/v2/charge`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: basicAuth,
      },
      body: JSON.stringify(chargePayload),
    });
  } catch (err) {
    console.error('Midtrans charge network error:', err);
    return jsonResponse(
      { code: 'GATEWAY_UNREACHABLE', error: 'Tidak dapat menghubungi Midtrans. Coba lagi beberapa saat.' },
      502,
    );
  }

  const chargeData = (await chargeRes.json().catch(() => ({}))) as MidtransChargeResponse;

  // Handle duplicate order_id race (e.g., two tabs opened /pay simultaneously)
  if (chargeData.status_code === '406') {
    await new Promise((r) => setTimeout(r, 300));
    const { data: raced } = await supabaseAdmin
      .from('payments')
      .select('provider, status, reference, gateway_order_id, qr_url, qr_string, acquirer, amount, expires_at')
      .eq('order_id', order.id)
      .maybeSingle();

    if (raced?.status === 'succeeded') {
      return jsonResponse({ status: 'paid', orderId: order.id, isSandbox });
    }
    if (raced && (raced.qr_url || raced.qr_string)) {
      return jsonResponse({
        status: 'pending',
        orderId: order.id,
        provider: raced.provider,
        reference: raced.reference,
        gatewayOrderId: raced.gateway_order_id ?? gatewayOrderId,
        qrUrl: raced.qr_url,
        qrString: raced.qr_string,
        acquirer: raced.acquirer ?? 'gopay',
        amount: raced.amount,
        expiresAt: raced.expires_at ?? order.expires_at,
        isSandbox,
      });
    }
    return await syncFromMidtrans(gatewayOrderId);
  }

  const qrUrl = extractQrUrl(chargeData.actions);
  const qrString = typeof chargeData.qr_string === 'string' ? chargeData.qr_string : null;

  if (chargeData.status_code !== '201' || !chargeData.transaction_id || (!qrUrl && !qrString)) {
    console.error('Midtrans charge rejected:', {
      httpStatus: chargeRes.status,
      statusCode: chargeData.status_code,
      statusMessage: chargeData.status_message,
      validation: chargeData.validation_messages,
    });
    const detail = chargeData.status_message
      ? ` (${chargeData.status_message})`
      : '';
    return jsonResponse(
      {
        code: 'GATEWAY_ERROR',
        midtransStatusCode: chargeData.status_code ?? String(chargeRes.status),
        error: `Gagal membuat kode QRIS di Midtrans${detail}.`,
      },
      502,
    );
  }

  const gatewayExpiryIso = parseMidtransWibTime(chargeData.expiry_time);
  const effectiveExpiresAt =
    gatewayExpiryIso && Date.parse(gatewayExpiryIso) < orderExpiresMs
      ? gatewayExpiryIso
      : order.expires_at;

  const { error: upsertErr } = await supabaseAdmin
    .from('payments')
    .upsert(
      {
        order_id: order.id,
        provider: providerName,
        method: 'qris',
        amount: order.amount_due_now,
        status: 'pending',
        reference: chargeData.transaction_id,
        gateway_order_id: gatewayOrderId,
        qr_url: qrUrl,
        qr_string: qrString,
        acquirer: chargeData.acquirer ?? 'gopay',
        expires_at: effectiveExpiresAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'order_id' },
    );

  if (upsertErr) {
    console.error('Failed saving pending QRIS payment:', upsertErr.message);
  }

  return jsonResponse({
    status: 'pending',
    orderId: order.id,
    provider: providerName,
    reference: chargeData.transaction_id,
    gatewayOrderId,
    qrUrl,
    qrString,
    acquirer: chargeData.acquirer ?? 'gopay',
    amount: order.amount_due_now,
    expiresAt: effectiveExpiresAt,
    isSandbox,
  });
});
