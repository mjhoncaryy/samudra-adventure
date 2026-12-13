-- 0005_security_hardening.sql
-- Application-layer & database security hardening:
-- 1. Enforce length/format CHECK constraints on public.profiles and public.orders.delivery_notes.
-- 2. Add partial index for fast per-user active pending order lookups.
-- 3. Harden get_availability() date horizon bounds.
-- 4. Harden create_order() against inventory-holding DoS (max 2 active pending holds, max 6 orders/hour,
--    per-user profile row lock to stop race bypass, max 90-day horizon, max 32 KB payload, max 300-char notes).

-- ---------------------------------------------------------------------------
-- 1. Schema CHECK constraints
-- ---------------------------------------------------------------------------

alter table public.profiles
  drop constraint if exists profiles_full_name_length_check;

alter table public.profiles
  add constraint profiles_full_name_length_check
    check (char_length(trim(full_name)) between 2 and 120);

alter table public.profiles
  drop constraint if exists profiles_phone_format_check;

alter table public.profiles
  add constraint profiles_phone_format_check
    check (
      phone is null
      or regexp_replace(trim(phone), '[\s\-()]', '', 'g') ~ '^(\+62|62|0)8[0-9]{7,12}$'
    );

alter table public.orders
  drop constraint if exists orders_delivery_notes_length_check;

alter table public.orders
  add constraint orders_delivery_notes_length_check
    check (delivery_notes is null or char_length(delivery_notes) <= 300);

-- ---------------------------------------------------------------------------
-- 2. Partial index for per-user active pending order check
-- ---------------------------------------------------------------------------

create index if not exists orders_user_pending_expires_idx
  on public.orders (user_id, expires_at)
  where status = 'pending_payment';

-- ---------------------------------------------------------------------------
-- 3. Hardened get_availability(p_from, p_to)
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
  v_now           constant timestamptz := now();
  v_today_jakarta date := (v_now at time zone 'Asia/Jakarta')::date;
  v_from_local    timestamp;
  v_to_local      timestamp;
  v_from_date     date;
  v_to_date       date;
  v_days          integer;
  v_nights        integer;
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

  if v_from_date < v_today_jakarta - 1 or v_from_date > v_today_jakarta + 120 then
    raise exception 'INVALID_PERIOD: Tanggal pencarian maksimal 120 hari ke depan.'
      using errcode = '22023';
  end if;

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
-- 4. Hardened create_order(p_payload jsonb)
-- ---------------------------------------------------------------------------

create or replace function public.create_order(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_road_factor     constant double precision := 1.3;
  c_base_km         constant numeric := 3;
  c_base_fee        constant integer := 10000;
  c_per_km_fee      constant integer := 3000;
  c_max_km          constant numeric := 25;
  c_earth_radius_km constant double precision := 6371.0;
  c_max_pending     constant integer := 2;
  c_max_per_hour    constant integer := 6;
  c_max_horizon_day constant integer := 90;

  v_now                 constant timestamptz := now();
  v_user_id             uuid := (select auth.uid());
  v_user_role           text;
  v_active_pending      integer := 0;
  v_recent_orders       integer := 0;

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
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED: Silakan masuk terlebih dahulu.'
      using errcode = '28000';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'INVALID_PAYLOAD: Format data pesanan tidak valid.'
      using errcode = '22023';
  end if;

  if octet_length(p_payload::text) > 32768 then
    raise exception 'INVALID_PAYLOAD: Ukuran data pesanan terlalu besar.'
      using errcode = '22023';
  end if;

  -- Lock customer profile row to serialize concurrent create_order bursts from the same account.
  select p.role into v_user_role
  from public.profiles p
  where p.id = v_user_id
  for update;

  if v_user_role is null then
    raise exception 'PROFILE_NOT_FOUND: Profil pengguna belum tersedia.'
      using errcode = 'P0001';
  end if;

  if v_user_role <> 'customer' then
    raise exception 'FORBIDDEN: Hanya akun pelanggan yang dapat membuat pesanan.'
      using errcode = '42501';
  end if;

  -- Anti-inventory-hoarding cap: limit simultaneous unpaid pending holds per account.
  select count(*)::integer
  into v_active_pending
  from public.orders o
  where o.user_id = v_user_id
    and o.status = 'pending_payment'
    and o.expires_at > v_now;

  if v_active_pending >= c_max_pending then
    raise exception 'TOO_MANY_PENDING_ORDERS: Anda masih memiliki % pesanan menunggu pembayaran. Selesaikan pembayaran dulu atau tunggu batas 15 menit berakhir.', v_active_pending
      using errcode = 'P0001';
  end if;

  -- Anti-spam hourly rate limit per account.
  select count(*)::integer
  into v_recent_orders
  from public.orders o
  where o.user_id = v_user_id
    and o.created_at > v_now - interval '1 hour';

  if v_recent_orders >= c_max_per_hour then
    raise exception 'ORDER_RATE_LIMIT: Terlalu banyak percobaan pemesanan dalam satu jam terakhir. Coba lagi beberapa saat lagi.'
      using errcode = 'P0001';
  end if;

  if jsonb_typeof(p_payload -> 'terms_accepted') <> 'boolean'
     or (p_payload -> 'terms_accepted') <> 'true'::jsonb then
    raise exception 'TERMS_NOT_ACCEPTED: Ketentuan sewa wajib disetujui.'
      using errcode = '22023';
  end if;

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

  if v_pickup_date > v_today_jakarta + c_max_horizon_day then
    raise exception 'INVALID_PERIOD: Tanggal ambil maksimal % hari ke depan.', c_max_horizon_day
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

  v_customer_name := trim(coalesce(p_payload -> 'customer' ->> 'name', ''));
  if char_length(v_customer_name) < 2 or char_length(v_customer_name) > 120 then
    raise exception 'INVALID_CONTACT: Nama penerima harus 2 sampai 120 karakter.'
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

  if v_fulfillment = 'delivery' then
    v_delivery := p_payload -> 'delivery';
    if v_delivery is null or jsonb_typeof(v_delivery) <> 'object' then
      raise exception 'INVALID_DELIVERY: Data pengantaran wajib diisi.'
        using errcode = '22023';
    end if;

    v_delivery_address := trim(coalesce(v_delivery ->> 'address', ''));
    v_delivery_notes   := nullif(trim(coalesce(v_delivery ->> 'notes', '')), '');

    if char_length(v_delivery_address) < 5 or char_length(v_delivery_address) > 500 then
      raise exception 'INVALID_DELIVERY: Alamat pengantaran harus 5 sampai 500 karakter.'
        using errcode = '22023';
    end if;

    if v_delivery_notes is not null and char_length(v_delivery_notes) > 300 then
      raise exception 'INVALID_DELIVERY: Catatan pengantaran maksimal 300 karakter.'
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

  select array_agg(distinct (elem ->> 'variant_id')::uuid order by (elem ->> 'variant_id')::uuid)
  into v_req_ids
  from jsonb_array_elements(v_items) as elem;

  perform 1
  from public.product_variants pv
  where pv.id = any(v_req_ids)
  order by pv.id
  for update;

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

  v_total := v_rental_subtotal + v_sale_subtotal + v_delivery_fee;
  if v_payment_plan = 'full' then
    v_amount_due_now    := v_total;
    v_amount_due_pickup := 0;
  else
    v_amount_due_now    := ((v_rental_subtotal + 1) / 2) + v_sale_subtotal + v_delivery_fee;
    v_amount_due_pickup := v_total - v_amount_due_now;
  end if;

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
