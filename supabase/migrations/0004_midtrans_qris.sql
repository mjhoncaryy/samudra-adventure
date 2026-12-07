-- 0004_midtrans_qris.sql
-- Midtrans Core API QRIS support:
-- 1. Extend public.payments to cache pending QRIS charge payloads (qr_url, qr_string, acquirer, expires_at).
-- 2. Revoke client execution of simulate_payment so customers cannot self-mark orders paid.
-- 3. Add service_role-only atomic payment confirmation & terminal-status RPCs for webhook/sync Edge Functions.

-- ---------------------------------------------------------------------------
-- 1. Extend public.payments
-- ---------------------------------------------------------------------------

alter table public.payments
  drop constraint if exists payments_status_check;

alter table public.payments
  add constraint payments_status_check
    check (status in ('pending', 'succeeded', 'failed', 'expired'));

alter table public.payments
  alter column provider set default 'midtrans',
  alter column method set default 'qris',
  alter column status set default 'pending';

alter table public.payments
  add column if not exists gateway_order_id text,
  add column if not exists qr_url text,
  add column if not exists qr_string text,
  add column if not exists acquirer text,
  add column if not exists expires_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists payments_gateway_order_id_uidx
  on public.payments (gateway_order_id)
  where gateway_order_id is not null;

-- ---------------------------------------------------------------------------
-- 2. Disable client-callable dummy simulate_payment RPC
-- ---------------------------------------------------------------------------

revoke all on function public.simulate_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.simulate_payment(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Service-role-only atomic gateway payment confirmation (idempotent)
-- ---------------------------------------------------------------------------

create or replace function public.confirm_gateway_payment(
  p_order_id uuid,
  p_provider text,
  p_reference text,
  p_amount integer,
  p_gateway_order_id text default null,
  p_acquirer text default null,
  p_paid_at timestamptz default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := coalesce(p_paid_at, now());
  v_order record;
  v_sale_ids uuid[];
begin
  if p_order_id is null then
    raise exception 'INVALID_ORDER: ID pesanan wajib diisi.'
      using errcode = '22023';
  end if;

  if p_provider is null or trim(p_provider) = '' then
    raise exception 'INVALID_PROVIDER: Provider pembayaran wajib diisi.'
      using errcode = '22023';
  end if;

  if p_reference is null or trim(p_reference) = '' then
    raise exception 'INVALID_REFERENCE: Referensi transaksi wajib diisi.'
      using errcode = '22023';
  end if;

  -- Lock order row to serialize concurrent webhook + status-sync calls
  select
    o.id,
    o.order_number,
    o.status,
    o.amount_due_now,
    o.paid_at
  into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if v_order.id is null then
    raise exception 'ORDER_NOT_FOUND: Pesanan tidak ditemukan.'
      using errcode = 'P0001';
  end if;

  if p_amount is null or p_amount <> v_order.amount_due_now then
    raise exception 'AMOUNT_MISMATCH: Nominal pembayaran (%) tidak cocok dengan tagihan (%).',
      coalesce(p_amount::text, 'null'), v_order.amount_due_now::text
      using errcode = 'P0001';
  end if;

  -- Idempotent no-op if order is already paid (never double-decrement sale stock)
  if v_order.status = 'paid' then
    update public.payments
    set status = 'succeeded',
        provider = p_provider,
        reference = p_reference,
        gateway_order_id = coalesce(p_gateway_order_id, gateway_order_id, v_order.order_number),
        acquirer = coalesce(p_acquirer, acquirer),
        updated_at = now()
    where order_id = p_order_id
      and status <> 'succeeded';

    return 'already_paid';
  end if;

  if v_order.status = 'cancelled' then
    return 'ignored_cancelled';
  end if;

  -- Lock and decrement stock for sale items (e.g. Gas Portable, Ponco Sekali Pakai).
  -- Clamp at 0 on rare late settlements after hold expiry so settled money is always recorded.
  select array_agg(distinct oi.variant_id order by oi.variant_id)
  into v_sale_ids
  from public.order_items oi
  where oi.order_id = p_order_id
    and oi.kind = 'sale';

  if v_sale_ids is not null and array_length(v_sale_ids, 1) > 0 then
    perform 1
    from public.product_variants pv
    where pv.id = any(v_sale_ids)
    order by pv.id
    for update;

    update public.product_variants pv
    set stock = greatest(0, pv.stock - sub.qty)
    from (
      select oi.variant_id, sum(oi.quantity)::integer as qty
      from public.order_items oi
      where oi.order_id = p_order_id
        and oi.kind = 'sale'
      group by oi.variant_id
    ) as sub
    where pv.id = sub.variant_id;
  end if;

  insert into public.payments (
    order_id,
    provider,
    method,
    amount,
    status,
    reference,
    gateway_order_id,
    acquirer,
    updated_at
  )
  values (
    p_order_id,
    p_provider,
    'qris',
    v_order.amount_due_now,
    'succeeded',
    p_reference,
    coalesce(p_gateway_order_id, v_order.order_number),
    p_acquirer,
    now()
  )
  on conflict (order_id) do update
    set provider = excluded.provider,
        method = 'qris',
        amount = excluded.amount,
        status = 'succeeded',
        reference = excluded.reference,
        gateway_order_id = coalesce(excluded.gateway_order_id, public.payments.gateway_order_id),
        acquirer = coalesce(excluded.acquirer, public.payments.acquirer),
        updated_at = now();

  update public.orders
  set status = 'paid',
      paid_at = coalesce(v_order.paid_at, v_now)
  where id = p_order_id;

  return 'paid';
end;
$$;

revoke all on function public.confirm_gateway_payment(uuid, text, text, integer, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.confirm_gateway_payment(uuid, text, text, integer, text, text, timestamptz)
  to service_role;

-- ---------------------------------------------------------------------------
-- 4. Service-role-only terminal payment status handler (expire / cancel / deny)
-- ---------------------------------------------------------------------------

create or replace function public.mark_gateway_payment_terminal(
  p_order_id uuid,
  p_payment_status text,
  p_order_status text,
  p_reference text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
begin
  if p_payment_status not in ('expired', 'failed') then
    raise exception 'INVALID_PAYMENT_STATUS: Status pembayaran terminal tidak valid.'
      using errcode = '22023';
  end if;

  if p_order_status not in ('expired', 'cancelled') then
    raise exception 'INVALID_ORDER_STATUS: Status pesanan terminal tidak valid.'
      using errcode = '22023';
  end if;

  select o.id, o.status
  into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if v_order.id is null then
    return 'not_found';
  end if;

  -- Never downgrade a paid order
  if v_order.status = 'paid' then
    return 'already_paid';
  end if;

  update public.payments
  set status = p_payment_status,
      reference = coalesce(nullif(trim(p_reference), ''), reference),
      updated_at = now()
  where order_id = p_order_id
    and status <> 'succeeded';

  if v_order.status = 'pending_payment' then
    update public.orders
    set status = p_order_status
    where id = p_order_id;
  end if;

  return p_order_status;
end;
$$;

revoke all on function public.mark_gateway_payment_terminal(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.mark_gateway_payment_terminal(uuid, text, text, text)
  to service_role;
