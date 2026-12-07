-- 0001_schema.sql
-- Samudra Adventure MVP database schema (PRD v0.3 Section 7.1 & 7.2)
-- Money stored as integer rupiah; timestamps as timestamptz (business TZ: Asia/Jakarta).

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  phone       text,
  role        text not null default 'customer' check (role in ('customer', 'admin')),
  created_at  timestamptz not null default now()
);

create table public.categories (
  id          smallint generated always as identity primary key,
  slug        text unique not null,
  name        text not null,
  sort_order  smallint not null default 0
);

create table public.products (
  id                uuid primary key default gen_random_uuid(),
  slug              text unique not null,
  category_id       smallint not null references public.categories(id),
  name              text not null,
  kind              text not null default 'rental' check (kind in ('rental', 'sale')),
  price             integer not null check (price > 0),        -- FR-ADM-09: integer rupiah > 0
  compare_at_price  integer check (compare_at_price > price),  -- optional struck-through price
  price_note        text,                                      -- e.g. 'per pasang'
  description       text,                                      -- short specs, newline separated
  includes          text,                                      -- 'Sudah termasuk' text
  notes             text,                                      -- e.g. 'Belum termasuk gas'
  image_path        text,                                      -- Storage path in bucket product-images
  is_active         boolean not null default true,
  sort_order        smallint not null default 0,
  created_at        timestamptz not null default now()
);

-- Every product has at least one variant. Single-option products use name = 'Standar'.
create table public.product_variants (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products(id) on delete cascade,
  name        text not null,
  stock       integer not null default 0 check (stock between 0 and 999),
  image_path  text,                                            -- optional variant-specific photo path
  sort_order  smallint not null default 0,
  is_active   boolean not null default true,
  unique (product_id, name)
);

create table public.basecamps (
  id         smallint generated always as identity primary key,
  slug       text unique not null,
  name       text not null,
  address    text not null,
  lat        double precision not null,
  lng        double precision not null,
  is_active  boolean not null default true
);

create table public.orders (
  id                    uuid primary key default gen_random_uuid(),
  order_number          text unique not null,                  -- SA-YYMMDD-XXXX
  user_id               uuid not null references auth.users(id),
  status                text not null default 'pending_payment'
                          check (status in ('pending_payment', 'paid', 'expired', 'cancelled')),
  fulfillment           text not null check (fulfillment in ('pickup', 'delivery')),
  basecamp_id           smallint not null references public.basecamps(id),
  pickup_at             timestamptz not null,
  return_at             timestamptz not null,
  nights                smallint not null check (nights between 1 and 10),
  customer_name         text not null,
  customer_phone        text not null,
  delivery_address      text,
  delivery_notes        text,
  delivery_lat          double precision,
  delivery_lng          double precision,
  delivery_distance_km  numeric(6, 2) check (
                          delivery_distance_km is null
                          or (delivery_distance_km >= 0 and delivery_distance_km <= 25)
                        ),
  delivery_fee          integer not null default 0 check (delivery_fee >= 0),
  rental_subtotal       integer not null check (rental_subtotal >= 0),
  sale_subtotal         integer not null check (sale_subtotal >= 0),
  total                 integer not null check (total >= 0),
  payment_plan          text not null check (payment_plan in ('full', 'deposit')),
  amount_due_now        integer not null check (amount_due_now >= 0),
  amount_due_at_pickup  integer not null check (amount_due_at_pickup >= 0),
  terms_accepted_at     timestamptz not null,
  expires_at            timestamptz not null,                  -- created_at + 15 min
  paid_at               timestamptz,
  created_at            timestamptz not null default now(),
  check (return_at > pickup_at),
  check (total = rental_subtotal + sale_subtotal + delivery_fee),
  check (amount_due_now + amount_due_at_pickup = total),
  check (
    fulfillment = 'pickup'
    or (
      delivery_address is not null
      and delivery_lat is not null
      and delivery_lng is not null
      and delivery_distance_km is not null
    )
  )
);

create table public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders(id) on delete cascade,
  variant_id    uuid not null references public.product_variants(id),
  product_name  text not null,                                 -- snapshot at order time
  variant_name  text not null,                                 -- snapshot
  kind          text not null check (kind in ('rental', 'sale')),
  unit_price    integer not null check (unit_price > 0),       -- snapshot
  quantity      integer not null check (quantity > 0),
  nights        smallint not null check (nights >= 1),         -- order nights for rental, 1 for sale
  line_total    integer not null check (line_total > 0)
);

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null unique references public.orders(id) on delete cascade,
  provider    text not null default 'dummy',
  method      text not null check (method in ('bank_transfer', 'qris', 'ewallet')),
  amount      integer not null check (amount >= 0),
  status      text not null default 'succeeded' check (status in ('succeeded', 'failed')),
  reference   text not null,                                   -- e.g. DUMMY-<hex>
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes (FK columns + query/RLS paths)
-- ---------------------------------------------------------------------------

create index products_category_sort_idx
  on public.products (category_id, sort_order);

create index orders_status_pickup_at_idx
  on public.orders (status, pickup_at);

create index orders_user_id_created_at_idx
  on public.orders (user_id, created_at desc);

create index orders_basecamp_id_idx
  on public.orders (basecamp_id);

create index orders_active_window_idx
  on public.orders (pickup_at, return_at, expires_at)
  where status in ('paid', 'pending_payment');

create index order_items_order_id_idx
  on public.order_items (order_id);

create index order_items_variant_id_idx
  on public.order_items (variant_id);

-- ---------------------------------------------------------------------------
-- Triggers & internal helpers (kept in private schema off the public Data API)
-- ---------------------------------------------------------------------------

-- Auto-create customer profile on Supabase Auth signup (FR-AUTH-01).
-- Role is always forced to 'customer' so user_metadata can never escalate privileges.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Admin role check helper used inside RLS policies (wrapped in SELECT for initPlan caching).
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function private.is_admin() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;
