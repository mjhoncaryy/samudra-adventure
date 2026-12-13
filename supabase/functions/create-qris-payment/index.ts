import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.8';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://samudra-adventure.web.id',
  'https://www.samudra-adventure.web.id',
  'https://samudra-adventure.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3006',
  'http://127.0.0.1:3006',
];

const SYNC_COOLDOWN_MS = 5000;
const MAX_BODY_BYTES = 4096;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getAllowedOrigins(): Set<string> {
  const extra = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]);
}

function buildCorsHeaders(origin: string | null, allowed: Set<string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
  if (origin && allowed.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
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
  const allowedOrigins = getAllowedOrigins();
  const origin = req.headers.get('Origin');
  const corsHeaders = buildCorsHeaders(origin, allowedOrigins);

  if (req.method === 'OPTIONS') {
    if (origin && !allowedOrigins.has(origin)) {
      return new Response(null, { status: 403, headers: corsHeaders });
    }
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse(
      { code: 'FORBIDDEN_ORIGIN', error: 'Origin permintaan tidak diizinkan.' },
      403,
      corsHeaders,
    );
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      { code: 'METHOD_NOT_ALLOWED', error: 'Metode tidak diizinkan.' },
      405,
      corsHeaders,
    );
  }

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonResponse(
      { code: 'PAYLOAD_TOO_LARGE', error: 'Ukuran permintaan terlalu besar.' },
      413,
      corsHeaders,
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const midtransServerKey = (Deno.env.get('MIDTRANS_SERVER_KEY') ?? '').trim();
  const isProduction = (Deno.env.get('MIDTRANS_IS_PRODUCTION') ?? 'false').trim().toLowerCase() === 'true';
  const isSandbox = !isProduction;

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { code: 'SERVER_CONFIG', error: 'Konfigurasi server belum lengkap.' },
      500,
      corsHeaders,
    );
  }
  if (!midtransServerKey) {
    return jsonResponse(
      { code: 'GATEWAY_CONFIG', error: 'Konfigurasi payment gateway belum lengkap.' },
      500,
      corsHeaders,
    );
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return jsonResponse(
      { code: 'UNAUTHENTICATED', error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' },
      401,
      corsHeaders,
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token);

  if (authError || !user) {
    return jsonResponse(
      { code: 'UNAUTHENTICATED', error: 'Sesi tidak valid. Silakan masuk kembali.' },
      401,
      corsHeaders,
    );
  }

  let body: { orderId?: string; mode?: 'create' | 'sync' };
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) {
      return jsonResponse(
        { code: 'PAYLOAD_TOO_LARGE', error: 'Ukuran permintaan terlalu besar.' },
        413,
        corsHeaders,
      );
    }
    body = JSON.parse(raw);
  } catch {
    return jsonResponse(
      { code: 'INVALID_BODY', error: 'Format permintaan tidak valid.' },
      400,
      corsHeaders,
    );
  }

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const mode = body.mode === 'sync' ? 'sync' : 'create';

  if (!UUID_RE.test(orderId)) {
    return jsonResponse(
      { code: 'INVALID_ORDER', error: 'ID pesanan tidak valid.' },
      400,
      corsHeaders,
    );
  }

  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .select('id, order_number, user_id, status, payment_plan, amount_due_now, customer_name, customer_phone, expires_at')
    .eq('id', orderId)
    .maybeSingle();

  if (orderError) {
    return jsonResponse(
      { code: 'DB_ERROR', error: 'Gagal membaca data pesanan.' },
      500,
      corsHeaders,
    );
  }

  if (!order || order.user_id !== user.id) {
    return jsonResponse(
      { code: 'ORDER_NOT_FOUND', error: 'Pesanan tidak ditemukan atau bukan milik akun Anda.' },
      404,
      corsHeaders,
    );
  }

  if (order.status === 'paid') {
    return jsonResponse({ status: 'paid', orderId: order.id, isSandbox }, 200, corsHeaders);
  }

  if (order.status === 'expired') {
    return jsonResponse(
      { code: 'ORDER_EXPIRED', status: 'expired', error: 'Waktu pembayaran 15 menit sudah habis.', isSandbox },
      409,
      corsHeaders,
    );
  }

  if (order.status !== 'pending_payment') {
    return jsonResponse(
      { code: 'ORDER_NOT_PAYABLE', status: 'failed', error: 'Pesanan ini tidak dapat dibayar.', isSandbox },
      409,
      corsHeaders,
    );
  }

  const { data: existingPayment } = await supabaseAdmin
    .from('payments')
    .select('id, provider, method, amount, status, reference, gateway_order_id, qr_url, qr_string, acquirer, expires_at, updated_at')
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
        return jsonResponse(
          { code: 'AMOUNT_MISMATCH', error: 'Nominal dari payment gateway tidak cocok.' },
          409,
          corsHeaders,
        );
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
        return jsonResponse(
          { code: 'CONFIRM_ERROR', error: 'Gagal mencatat pembayaran yang sudah berhasil.' },
          500,
          corsHeaders,
        );
      }

      return jsonResponse({ status: 'paid', orderId: order!.id, isSandbox }, 200, corsHeaders);
    }

    if (txStatus === 'expire') {
      await supabaseAdmin.rpc('mark_gateway_payment_terminal', {
        p_order_id: order!.id,
        p_payment_status: 'expired',
        p_order_status: 'expired',
        p_reference: statusData.transaction_id ?? null,
      });
      return jsonResponse(
        {
          status: 'expired',
          code: 'ORDER_EXPIRED',
          error: 'Waktu pembayaran QRIS sudah habis.',
          isSandbox,
        },
        200,
        corsHeaders,
      );
    }

    if (txStatus === 'cancel' || txStatus === 'deny' || txStatus === 'failure') {
      await supabaseAdmin.rpc('mark_gateway_payment_terminal', {
        p_order_id: order!.id,
        p_payment_status: 'failed',
        p_order_status: 'cancelled',
        p_reference: statusData.transaction_id ?? null,
      });
      return jsonResponse(
        {
          status: 'failed',
          code: 'PAYMENT_FAILED',
          error: 'Pembayaran QRIS dibatalkan atau ditolak.',
          isSandbox,
        },
        200,
        corsHeaders,
      );
    }

    if (existingPayment?.id) {
      await supabaseAdmin
        .from('payments')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', existingPayment.id);
    }

    return jsonResponse(
      {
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
      },
      200,
      corsHeaders,
    );
  }

  if (mode === 'sync') {
    const gatewayOrderId = existingPayment?.gateway_order_id ?? order.order_number;
    if (!existingPayment) {
      const remainingMs = Date.parse(order.expires_at) - Date.now();
      if (remainingMs <= 0) {
        return jsonResponse(
          { status: 'expired', code: 'ORDER_EXPIRED', error: 'Waktu pembayaran 15 menit sudah habis.', isSandbox },
          200,
          corsHeaders,
        );
      }
      return jsonResponse(
        { status: 'pending', orderId: order.id, amount: order.amount_due_now, expiresAt: order.expires_at, isSandbox },
        200,
        corsHeaders,
      );
    }

    // Throttle rapid manual status-check clicks to protect Midtrans API quota.
    if (existingPayment.status === 'pending' && existingPayment.updated_at) {
      const elapsedMs = Date.now() - Date.parse(existingPayment.updated_at);
      if (Number.isFinite(elapsedMs) && elapsedMs >= 0 && elapsedMs < SYNC_COOLDOWN_MS) {
        return jsonResponse(
          {
            status: 'pending',
            orderId: order.id,
            provider: existingPayment.provider,
            reference: existingPayment.reference,
            gatewayOrderId,
            qrUrl: existingPayment.qr_url,
            qrString: existingPayment.qr_string,
            acquirer: existingPayment.acquirer ?? 'gopay',
            amount: existingPayment.amount,
            expiresAt: existingPayment.expires_at ?? order.expires_at,
            isSandbox,
          },
          200,
          corsHeaders,
        );
      }
    }

    return await syncFromMidtrans(gatewayOrderId);
  }

  // mode === 'create'
  const nowMs = Date.now();
  const orderExpiresMs = Date.parse(order.expires_at);
  const remainingSeconds = Math.floor((orderExpiresMs - nowMs) / 1000);

  if (remainingSeconds <= 0) {
    if (existingPayment?.gateway_order_id) {
      return await syncFromMidtrans(existingPayment.gateway_order_id);
    }
    return jsonResponse(
      { code: 'ORDER_EXPIRED', status: 'expired', error: 'Waktu pembayaran 15 menit sudah habis. Stok telah dilepas kembali.', isSandbox },
      409,
      corsHeaders,
    );
  }

  if (existingPayment?.status === 'succeeded') {
    return jsonResponse({ status: 'paid', orderId: order.id, isSandbox }, 200, corsHeaders);
  }

  if (
    existingPayment &&
    existingPayment.status === 'pending' &&
    existingPayment.provider === providerName &&
    (existingPayment.qr_url || existingPayment.qr_string) &&
    (!existingPayment.expires_at || Date.parse(existingPayment.expires_at) > nowMs + 5000)
  ) {
    return jsonResponse(
      {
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
      },
      200,
      corsHeaders,
    );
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
      { code: 'GATEWAY_UNREACHABLE', error: 'Tidak dapat menghubungi layanan pembayaran. Coba lagi beberapa saat.' },
      502,
      corsHeaders,
    );
  }

  const chargeData = (await chargeRes.json().catch(() => ({}))) as MidtransChargeResponse;

  if (chargeData.status_code === '406') {
    await new Promise((r) => setTimeout(r, 300));
    const { data: raced } = await supabaseAdmin
      .from('payments')
      .select('provider, status, reference, gateway_order_id, qr_url, qr_string, acquirer, amount, expires_at')
      .eq('order_id', order.id)
      .maybeSingle();

    if (raced?.status === 'succeeded') {
      return jsonResponse({ status: 'paid', orderId: order.id, isSandbox }, 200, corsHeaders);
    }
    if (raced && (raced.qr_url || raced.qr_string)) {
      return jsonResponse(
        {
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
        },
        200,
        corsHeaders,
      );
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
    return jsonResponse(
      {
        code: 'GATEWAY_ERROR',
        error: 'Gagal membuat kode QRIS saat ini. Silakan coba muat ulang beberapa saat lagi.',
      },
      502,
      corsHeaders,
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

  return jsonResponse(
    {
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
    },
    200,
    corsHeaders,
  );
});
