-- 0003_rpc.sql
-- Business-logic RPCs (source of truth per PRD v0.3 Section 8.1-8.5).
-- All functions use SECURITY DEFINER with empty search_path and explicit auth/input validation.

-- ---------------------------------------------------------------------------
-- 1. get_availability(p_from, p_to) -> (variant_id, available)
--    Callable by anon & authenticated. Returns counts only (no PII / order rows).
-- ---------------------------------------------------------------------------

create or replace function public.get_availability(
  p_from timestamptz,
  p_to   timestamptz
)
returns table (
  variant_id uuid,
  available  integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now         constant timestamptz := now();
  v_from_local  timestamp;
  v_to_local    timestamp;
  v_from_date   date;
  v_to_date     date;
  v_days        integer;
  v_nights      integer;
begin
  if p_from is null or p_to is null then
    raise exception 'INVALID_PERIOD: Tanggal ambil dan kembali wajib diisi.'
      using errcode = '22023';
  end if;

  if p_to <= p_from then
    raise exception 'INVALID_PERIOD: Waktu kembali harus lebih lambat dari waktu ambil.'
      using errcode = '22023';
  end if;

  v_from_local := p_from at time zone 'Asia/Jakarta';
  v_to_local   := p_to   at time zone 'Asia/Jakarta';

  if v_from_local::time < time '06:00' or v_from_local::time > time '20:00'
     or v_to_local::time < time '06:00' or v_to_local::time > time '20:00' then
    raise exception 'INVALID_HOURS: Jam ambil dan kembali harus antara 06.00 sampai 20.00 WIB.'
      using errcode = '22023';
  end if;

  v_from_date := v_from_local::date;
  v_to_date   := v_to_local::date;
  v_days      := v_to_date - v_from_date;

  if v_days < 0 or v_days > 10 then
    raise exception 'INVALID_PERIOD: Lama sewa maksimal 10 hari.'
      using errcode = '22023';
  end if;

  v_nights := greatest(v_days, 1);

  return query
  with requested_nights as (
    select gs::date as night_date
    from generate_series(
      v_from_date,
      v_from_date + (v_nights - 1),
      interval '1 day'
    ) as gs
  ),
  active_orders as (
    select
      o.id,
      o.status,
      (o.pickup_at at time zone 'Asia/Jakarta')::date as start_date,
      ((o.pickup_at at time zone 'Asia/Jakarta')::date + o.nights) as end_date_excl
    from public.orders o
    where o.status = 'paid'
       or (o.status = 'pending_payment' and o.expires_at > v_now)
  ),
  rental_night_totals as (
    select
      oi.variant_id,
      rn.night_date,
      sum(oi.quantity)::integer as booked_qty
    from public.order_items oi
    join active_orders ao on ao.id = oi.order_id
    join requested_nights rn
      on rn.night_date >= ao.start_date
     and rn.night_date <  ao.end_date_excl
    where oi.kind = 'rental'
    group by oi.variant_id, rn.night_date
  ),
  rental_peak as (
    select
      rnt.variant_id,
      max(rnt.booked_qty)::integer as max_booked
    from rental_night_totals rnt
    group by rnt.variant_id
  ),
  sale_holds as (
    select
      oi.variant_id,
      sum(oi.quantity)::integer as held_qty
    from public.order_items oi
    join active_orders ao on ao.id = oi.order_id
    where oi.kind = 'sale'
      and ao.status = 'pending_payment'
    group by oi.variant_id
  )
  select
    pv.id as variant_id,
    case
      when p.kind = 'sale' then greatest(0, pv.stock - coalesce(sh.held_qty, 0))
      else greatest(0, pv.stock - coalesce(rp.max_booked, 0))
    end::integer as available
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  left join rental_peak rp on rp.variant_id = pv.id
  left join sale_holds sh on sh.variant_id = pv.id
  where pv.is_active = true
    and p.is_active = true
  order by pv.id;
end;
$$;

revoke all on function public.get_availability(timestamptz, timestamptz) from public;
grant execute on function public.get_availability(timestamptz, timestamptz)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Internal helper for unique order number (SA-YYMMDD-XXXX, Jakarta date)
-- ---------------------------------------------------------------------------

create or replace function private.generate_order_number(p_now timestamptz)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 chars, avoids 0/O/1/I
  v_bytes    bytea := extensions.gen_random_bytes(4);
  v_suffix   text := '';
  v_idx      integer;
begin
  for v_idx in 0..3 loop
    v_suffix := v_suffix || substr(c_alphabet, (get_byte(v_bytes, v_idx) % 32) + 1, 1);
  end loop;
  return 'SA-' || to_char(p_now at time zone 'Asia/Jakarta', 'YYMMDD') || '-' || v_suffix;
end;
$$;

revoke all on function private.generate_order_number(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. create_order(p_payload jsonb) -> uuid
--    Atomic server-side validation, FOR UPDATE locking, pricing, and order creation.
-- ---------------------------------------------------------------------------

create or replace function public.create_order(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Constants mirrored from src/lib/rental/config.ts (PRD Section 8.3 & 8.5)
  c_road_factor     constant double precision := 1.3;
  c_base_km         constant numeric := 3;
  c_base_fee        constant integer := 10000;
  c_per_km_fee      constant integer := 3000;
  c_max_km          constant numeric := 25;
  c_earth_radius_km constant double precision := 6371.0;

  v_now                 constant timestamptz := now();
  v_user_id             uuid := (select auth.uid());
  v_user_role           text;

  v_pickup_at           timestamptz;
  v_return_at           timestamptz;
  v_pickup_local        timestamp;
  v_return_local        timestamp;
  v_pickup_date         date;
  v_return_date         date;
  v_today_jakarta       date := (v_now at time zone 'Asia/Jakarta')::date;
  v_days                integer;
  v_nights              smallint;

  v_fulfillment         text;
  v_payment_plan        text;
  v_basecamp_slug       text;
  v_basecamp            record;

  v_customer_name       text;
  v_customer_phone      text;

  v_delivery            jsonb;
  v_delivery_address    text := null;
  v_delivery_notes      text := null;
  v_delivery_lat        double precision := null;
  v_delivery_lng        double precision := null;
  v_dlat                double precision;
  v_dlng                double precision;
  v_hav                 double precision;
  v_straight_km         double precision;
  v_distance_km         numeric(6, 2) := null;
  v_delivery_fee        integer := 0;

  v_items               jsonb;
  v_elem                jsonb;
  v_req_ids             uuid[];
  v_missing_count       integer;
  v_shortages           jsonb := '[]'::jsonb;

  v_rental_subtotal     integer := 0;
  v_sale_subtotal       integer := 0;
  v_total               integer := 0;
  v_amount_due_now      integer := 0;
  v_amount_due_pickup   integer := 0;

  v_order_id            uuid;
  v_order_number        text;
  v_attempt             integer := 0;
  v_rec                 record;
begin
  -- Auth & role check
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED: Silakan masuk terlebih dahulu.'
      using errcode = '28000';
  end if;

  select p.role into v_user_role
  from public.profiles p
  where p.id = v_user_id;

  if v_user_role is null then
    raise exception 'PROFILE_NOT_FOUND: Profil pengguna belum tersedia.'
      using errcode = 'P0001';
  end if;

  if v_user_role <> 'customer' then
    raise exception 'FORBIDDEN: Hanya akun pelanggan yang dapat membuat pesanan.'
      using errcode = '42501';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'INVALID_PAYLOAD: Format data pesanan tidak valid.'
      using errcode = '22023';
  end if;

  -- Rental terms acceptance (FR-CHK-08)
  if jsonb_typeof(p_payload -> 'terms_accepted') <> 'boolean'
     or (p_payload -> 'terms_accepted') <> 'true'::jsonb then
    raise exception 'TERMS_NOT_ACCEPTED: Ketentuan sewa wajib disetujui.'
      using errcode = '22023';
  end if;

  -- Parse & validate rental period (FR-SHOP-01, FR-SHOP-02, Section 8.1)
  begin
    v_pickup_at := (p_payload ->> 'pickup_at')::timestamptz;
    v_return_at := (p_payload ->> 'return_at')::timestamptz;
  exception when others then
    raise exception 'INVALID_PERIOD: Format tanggal ambil atau kembali tidak valid.'
      using errcode = '22023';
  end;

  if v_pickup_at is null or v_return_at is null then
    raise exception 'INVALID_PERIOD: Tanggal ambil dan kembali wajib diisi.'
      using errcode = '22023';
  end if;

  if v_return_at <= v_pickup_at then
    raise exception 'INVALID_PERIOD: Waktu kembali harus lebih lambat dari waktu ambil.'
      using errcode = '22023';
  end if;

  v_pickup_local := v_pickup_at at time zone 'Asia/Jakarta';
  v_return_local := v_return_at at time zone 'Asia/Jakarta';
  v_pickup_date  := v_pickup_local::date;
  v_return_date  := v_return_local::date;

  if v_pickup_date < v_today_jakarta then
    raise exception 'INVALID_PERIOD: Tanggal ambil tidak boleh di masa lalu.'
      using errcode = '22023';
  end if;

  if v_pickup_local::time < time '06:00' or v_pickup_local::time > time '20:00'
     or v_return_local::time < time '06:00' or v_return_local::time > time '20:00' then
    raise exception 'INVALID_HOURS: Jam ambil dan kembali harus antara 06.00 sampai 20.00 WIB.'
      using errcode = '22023';
  end if;

  v_days := v_return_date - v_pickup_date;
  if v_days < 0 or v_days > 10 then
    raise exception 'INVALID_PERIOD: Lama sewa maksimal 10 hari.'
      using errcode = '22023';
  end if;

  v_nights := greatest(v_days, 1)::smallint;

  -- Fulfillment & payment plan
  v_fulfillment  := coalesce(p_payload ->> 'fulfillment', '');
  v_payment_plan := coalesce(p_payload ->> 'payment_plan', '');

  if v_fulfillment not in ('pickup', 'delivery') then
    raise exception 'INVALID_FULFILLMENT: Pilihan pengambilan harus pickup atau delivery.'
      using errcode = '22023';
  end if;

  if v_payment_plan not in ('full', 'deposit') then
    raise exception 'INVALID_PAYMENT_PLAN: Pilihan pembayaran harus full atau deposit.'
      using errcode = '22023';
  end if;

  -- Customer contact (FR-CHK-05)
  v_customer_name := trim(coalesce(p_payload -> 'customer' ->> 'name', ''));
  if length(v_customer_name) < 2 or length(v_customer_name) > 120 then
    raise exception 'INVALID_CONTACT: Nama penerima minimal 2 karakter.'
      using errcode = '22023';
  end if;

  v_customer_phone := regexp_replace(
    trim(coalesce(p_payload -> 'customer' ->> 'phone', '')),
    '[\s\-()]',
    '',
    'g'
  );
  if v_customer_phone !~ '^(\+62|62|0)8[0-9]{7,12}$' then
    raise exception 'INVALID_CONTACT: Nomor HP harus nomor Indonesia aktif (diawali 08 atau +62).'
      using errcode = '22023';
  end if;

  -- Basecamp lookup (defaults to pasir-koja for MVP)
  v_basecamp_slug := coalesce(nullif(trim(p_payload ->> 'basecamp_slug'), ''), 'pasir-koja');
  select b.id, b.slug, b.lat, b.lng
  into v_basecamp
  from public.basecamps b
  where b.slug = v_basecamp_slug
    and b.is_active = true;

  if v_basecamp.id is null then
    raise exception 'INVALID_BASECAMP: Basecamp tidak ditemukan atau tidak aktif.'
      using errcode = '22023';
  end if;

  -- Delivery validation & server-side Haversine fee (Section 8.3)
  if v_fulfillment = 'delivery' then
    v_delivery := p_payload -> 'delivery';
    if v_delivery is null or jsonb_typeof(v_delivery) <> 'object' then
      raise exception 'INVALID_DELIVERY: Data pengantaran wajib diisi.'
        using errcode = '22023';
    end if;

    v_delivery_address := trim(coalesce(v_delivery ->> 'address', ''));
    v_delivery_notes   := nullif(trim(coalesce(v_delivery ->> 'notes', '')), '');

    if length(v_delivery_address) < 5 or length(v_delivery_address) > 500 then
      raise exception 'INVALID_DELIVERY: Alamat pengantaran minimal 5 karakter.'
        using errcode = '22023';
    end if;

    if jsonb_typeof(v_delivery -> 'lat') <> 'number'
       or jsonb_typeof(v_delivery -> 'lng') <> 'number' then
      raise exception 'INVALID_DELIVERY: Titik koordinat peta wajib dipilih.'
        using errcode = '22023';
    end if;

    v_delivery_lat := (v_delivery ->> 'lat')::double precision;
    v_delivery_lng := (v_delivery ->> 'lng')::double precision;

    if v_delivery_lat < -90 or v_delivery_lat > 90
       or v_delivery_lng < -180 or v_delivery_lng > 180 then
      raise exception 'INVALID_DELIVERY: Koordinat pengantaran di luar rentang valid.'
        using errcode = '22023';
    end if;

    v_dlat := radians(v_delivery_lat - v_basecamp.lat);
    v_dlng := radians(v_delivery_lng - v_basecamp.lng);
    v_hav  := sin(v_dlat / 2.0) ^ 2
            + cos(radians(v_basecamp.lat))
            * cos(radians(v_delivery_lat))
            * sin(v_dlng / 2.0) ^ 2;
    v_straight_km := 2.0 * c_earth_radius_km * atan2(sqrt(v_hav), sqrt(greatest(0.0, 1.0 - v_hav)));
    v_distance_km := round((v_straight_km * c_road_factor)::numeric, 2);

    if v_distance_km > c_max_km then
      raise exception 'OUT_OF_DELIVERY_RADIUS: Jarak antar (% km) melebihi batas maksimal % km.',
        v_distance_km, c_max_km
        using errcode = 'P0001',
              detail = jsonb_build_object('distance_km', v_distance_km, 'max_km', c_max_km)::text;
    end if;

    if v_distance_km <= c_base_km then
      v_delivery_fee := c_base_fee;
    else
      v_delivery_fee := c_base_fee + ceil(v_distance_km - c_base_km)::integer * c_per_km_fee;
    end if;
  end if;

  -- Validate items payload (reject empty, malformed UUIDs, decimals, non-positive quantities)
  v_items := p_payload -> 'items';
  if v_items is null or jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'EMPTY_CART: Keranjang pesanan tidak boleh kosong.'
      using errcode = '22023';
  end if;

  if jsonb_array_length(v_items) > 100 then
    raise exception 'INVALID_PAYLOAD: Jumlah baris barang terlalu banyak.'
      using errcode = '22023';
  end if;

  for v_elem in select value from jsonb_array_elements(v_items) loop
    if jsonb_typeof(v_elem) <> 'object'
       or coalesce(v_elem ->> 'variant_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(v_elem -> 'quantity') <> 'number'
       or coalesce(v_elem ->> 'quantity', '') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'INVALID_ITEMS: Setiap item harus memiliki variant_id valid dan quantity bulat 1-999.'
        using errcode = '22023';
    end if;
  end loop;

  -- Collect deduplicated variant IDs in deterministic sorted order for deadlock-free locking
  select array_agg(distinct (elem ->> 'variant_id')::uuid order by (elem ->> 'variant_id')::uuid)
  into v_req_ids
  from jsonb_array_elements(v_items) as elem;

  -- Lock requested variant rows (NFR-04: prevents concurrent overbooking)
  perform 1
  from public.product_variants pv
  where pv.id = any(v_req_ids)
  order by pv.id
  for update;

  -- Verify every requested variant exists and is active along with its parent product
  select count(*)::integer
  into v_missing_count
  from unnest(v_req_ids) as req(vid)
  left join public.product_variants pv on pv.id = req.vid and pv.is_active = true
  left join public.products p on p.id = pv.product_id and p.is_active = true
  where p.id is null;

  if v_missing_count > 0 then
    raise exception 'INVALID_ITEMS: Sebagian barang atau varian tidak ditemukan atau tidak aktif.'
      using errcode = 'P0001';
  end if;

  -- Re-check availability under row lock & compute totals from current DB prices
  for v_rec in
    with req_lines as (
      select
        (elem ->> 'variant_id')::uuid as variant_id,
        sum((elem ->> 'quantity')::integer)::integer as qty
      from jsonb_array_elements(v_items) as elem
      group by (elem ->> 'variant_id')::uuid
    ),
    requested_nights as (
      select gs::date as night_date
      from generate_series(
        v_pickup_date,
        v_pickup_date + (v_nights - 1),
        interval '1 day'
      ) as gs
    ),
    active_orders as (
      select
        o.id,
        o.status,
        (o.pickup_at at time zone 'Asia/Jakarta')::date as start_date,
        ((o.pickup_at at time zone 'Asia/Jakarta')::date + o.nights) as end_date_excl
      from public.orders o
      where o.status = 'paid'
         or (o.status = 'pending_payment' and o.expires_at > v_now)
    ),
    rental_night_totals as (
      select
        oi.variant_id,
        rn.night_date,
        sum(oi.quantity)::integer as booked_qty
      from public.order_items oi
      join active_orders ao on ao.id = oi.order_id
      join requested_nights rn
        on rn.night_date >= ao.start_date
       and rn.night_date <  ao.end_date_excl
      where oi.kind = 'rental'
        and oi.variant_id = any(v_req_ids)
      group by oi.variant_id, rn.night_date
    ),
    rental_peak as (
      select rnt.variant_id, max(rnt.booked_qty)::integer as max_booked
      from rental_night_totals rnt
      group by rnt.variant_id
    ),
    sale_holds as (
      select oi.variant_id, sum(oi.quantity)::integer as held_qty
      from public.order_items oi
      join active_orders ao on ao.id = oi.order_id
      where oi.kind = 'sale'
        and ao.status = 'pending_payment'
        and oi.variant_id = any(v_req_ids)
      group by oi.variant_id
    )
    select
      pv.id as variant_id,
      p.name as product_name,
      pv.name as variant_name,
      p.kind,
      p.price as unit_price,
      rl.qty,
      case
        when p.kind = 'sale' then greatest(0, pv.stock - coalesce(sh.held_qty, 0))
        else greatest(0, pv.stock - coalesce(rp.max_booked, 0))
      end::integer as available
    from req_lines rl
    join public.product_variants pv on pv.id = rl.variant_id
    join public.products p on p.id = pv.product_id
    left join rental_peak rp on rp.variant_id = pv.id
    left join sale_holds sh on sh.variant_id = pv.id
    order by pv.id
  loop
    if v_rec.qty > v_rec.available then
      v_shortages := v_shortages || jsonb_build_array(
        jsonb_build_object(
          'variant_id', v_rec.variant_id,
          'product_name', v_rec.product_name,
          'variant_name', v_rec.variant_name,
          'requested', v_rec.qty,
          'available', v_rec.available
        )
      );
    end if;

    if v_rec.kind = 'sale' then
      v_sale_subtotal := v_sale_subtotal + (v_rec.unit_price * v_rec.qty);
    else
      v_rental_subtotal := v_rental_subtotal + (v_rec.unit_price * v_rec.qty * v_nights);
    end if;
  end loop;

  if jsonb_array_length(v_shortages) > 0 then
    raise exception 'INSUFFICIENT_STOCK'
      using errcode = 'P0001',
            detail = v_shortages::text,
            hint = 'Stok sebagian barang tidak mencukupi untuk tanggal yang dipilih.';
  end if;

  -- Compute order totals & payment plan amounts (Section 8.2 & 8.4)
  v_total := v_rental_subtotal + v_sale_subtotal + v_delivery_fee;
  if v_payment_plan = 'full' then
    v_amount_due_now    := v_total;
    v_amount_due_pickup := 0;
  else
    -- Exact integer ceil(rental_subtotal * 0.5)
    v_amount_due_now    := ((v_rental_subtotal + 1) / 2) + v_sale_subtotal + v_delivery_fee;
    v_amount_due_pickup := v_total - v_amount_due_now;
  end if;

  -- Insert order with unique order_number retry loop
  loop
    v_attempt := v_attempt + 1;
    v_order_number := private.generate_order_number(v_now);
    begin
      insert into public.orders (
        order_number,
        user_id,
        status,
        fulfillment,
        basecamp_id,
        pickup_at,
        return_at,
        nights,
        customer_name,
        customer_phone,
        delivery_address,
        delivery_notes,
        delivery_lat,
        delivery_lng,
        delivery_distance_km,
        delivery_fee,
        rental_subtotal,
        sale_subtotal,
        total,
        payment_plan,
        amount_due_now,
        amount_due_at_pickup,
        terms_accepted_at,
        expires_at
      )
      values (
        v_order_number,
        v_user_id,
        'pending_payment',
        v_fulfillment,
        v_basecamp.id,
        v_pickup_at,
        v_return_at,
        v_nights,
        v_customer_name,
        v_customer_phone,
        v_delivery_address,
        v_delivery_notes,
        v_delivery_lat,
        v_delivery_lng,
        v_distance_km,
        v_delivery_fee,
        v_rental_subtotal,
        v_sale_subtotal,
        v_total,
        v_payment_plan,
        v_amount_due_now,
        v_amount_due_pickup,
        v_now,
        v_now + interval '15 minutes'
      )
      returning id into v_order_id;
      exit;
    exception when unique_violation then
      if v_attempt >= 10 then
        raise exception 'ORDER_NUMBER_CONFLICT: Gagal membuat nomor pesanan unik, coba lagi.'
          using errcode = 'P0001';
      end if;
    end;
  end loop;

  -- Insert immutable snapshot order_items (FR-ADM-10)
  with req_lines as (
    select
      (elem ->> 'variant_id')::uuid as variant_id,
      sum((elem ->> 'quantity')::integer)::integer as qty
    from jsonb_array_elements(v_items) as elem
    group by (elem ->> 'variant_id')::uuid
  )
  insert into public.order_items (
    order_id,
    variant_id,
    product_name,
    variant_name,
    kind,
    unit_price,
    quantity,
    nights,
    line_total
  )
  select
    v_order_id,
    pv.id,
    p.name,
    pv.name,
    p.kind,
    p.price,
    rl.qty,
    case when p.kind = 'sale' then 1::smallint else v_nights end,
    case when p.kind = 'sale' then p.price * rl.qty else p.price * rl.qty * v_nights end
  from req_lines rl
  join public.product_variants pv on pv.id = rl.variant_id
  join public.products p on p.id = pv.product_id
  order by p.sort_order, pv.sort_order;

  return v_order_id;
end;
$$;

revoke all on function public.create_order(jsonb) from public, anon;
grant execute on function public.create_order(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. simulate_payment(p_order_id uuid, p_method text) -> void
--    Idempotent dummy payment RPC (PRD Section 6.6 & 8.5).
-- ---------------------------------------------------------------------------

create or replace function public.simulate_payment(
  p_order_id uuid,
  p_method   text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now           constant timestamptz := now();
  v_user_id       uuid := (select auth.uid());
  v_order         record;
  v_sale_ids      uuid[];
  v_shortages     jsonb := '[]'::jsonb;
  v_rec           record;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED: Silakan masuk terlebih dahulu.'
      using errcode = '28000';
  end if;

  if p_order_id is null then
    raise exception 'INVALID_ORDER: ID pesanan wajib diisi.'
      using errcode = '22023';
  end if;

  if p_method is null or p_method not in ('bank_transfer', 'qris', 'ewallet') then
    raise exception 'INVALID_PAYMENT_METHOD: Metode pembayaran tidak didukung.'
      using errcode = '22023';
  end if;

  -- Lock order row so concurrent calls serialize cleanly
  select
    o.id,
    o.user_id,
    o.status,
    o.amount_due_now,
    o.expires_at
  into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if v_order.id is null or v_order.user_id <> v_user_id then
    raise exception 'ORDER_NOT_FOUND: Pesanan tidak ditemukan.'
      using errcode = 'P0001';
  end if;

  -- Idempotent no-op if already paid (FR-PAY-04)
  if v_order.status = 'paid' then
    return;
  end if;

  if v_order.status <> 'pending_payment' then
    raise exception 'ORDER_NOT_PAYABLE: Pesanan berstatus % tidak dapat dibayar.', v_order.status
      using errcode = 'P0001';
  end if;

  if v_order.expires_at <= v_now then
    raise exception 'ORDER_EXPIRED: Batas waktu pembayaran 15 menit telah berakhir.'
      using errcode = 'P0001';
  end if;

  -- Lock and decrement stock for sale items (e.g. Gas Portable, Ponco Sekali Pakai)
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

    for v_rec in
      select
        oi.variant_id,
        oi.product_name,
        oi.variant_name,
        sum(oi.quantity)::integer as qty,
        pv.stock
      from public.order_items oi
      join public.product_variants pv on pv.id = oi.variant_id
      where oi.order_id = p_order_id
        and oi.kind = 'sale'
      group by oi.variant_id, oi.product_name, oi.variant_name, pv.stock
      order by oi.variant_id
    loop
      if v_rec.stock < v_rec.qty then
        v_shortages := v_shortages || jsonb_build_array(
          jsonb_build_object(
            'variant_id', v_rec.variant_id,
            'product_name', v_rec.product_name,
            'variant_name', v_rec.variant_name,
            'requested', v_rec.qty,
            'available', v_rec.stock
          )
        );
      end if;
    end loop;

    if jsonb_array_length(v_shortages) > 0 then
      raise exception 'INSUFFICIENT_STOCK'
        using errcode = 'P0001',
              detail = v_shortages::text,
              hint = 'Stok barang beli sudah berubah sebelum pembayaran selesai.';
    end if;

    update public.product_variants pv
    set stock = pv.stock - sub.qty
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
    reference
  )
  values (
    p_order_id,
    'dummy',
    p_method,
    v_order.amount_due_now,
    'succeeded',
    'DUMMY-' || upper(replace(gen_random_uuid()::text, '-', ''))
  )
  on conflict (order_id) do nothing;

  update public.orders
  set status = 'paid',
      paid_at = v_now
  where id = p_order_id;
end;
$$;

revoke all on function public.simulate_payment(uuid, text) from public, anon;
grant execute on function public.simulate_payment(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Optional internal cleanup helper for stale pending orders (PRD Section 8.5)
-- ---------------------------------------------------------------------------

create or replace function private.expire_stale_pending_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  update public.orders
  set status = 'expired'
  where status = 'pending_payment'
    and expires_at <= now();
  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

revoke all on function private.expire_stale_pending_orders() from public, anon, authenticated;
