-- 0002_rls.sql
-- Row Level Security, explicit least-privilege grants (Data API exposure),
-- Storage bucket (product-images), and Realtime publication (PRD v0.3 Section 7.3-7.5).

-- ---------------------------------------------------------------------------
-- 1. Enable RLS on every public table
-- ---------------------------------------------------------------------------

alter table public.profiles         enable row level security;
alter table public.categories       enable row level security;
alter table public.products         enable row level security;
alter table public.product_variants enable row level security;
alter table public.basecamps        enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;
alter table public.payments         enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Explicit schema, table, and column-level privileges
--    Required because Supabase Data API no longer auto-exposes tables globally.
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;

revoke all on table
  public.profiles,
  public.categories,
  public.products,
  public.product_variants,
  public.basecamps,
  public.orders,
  public.order_items,
  public.payments
from public, anon, authenticated;

grant all on table
  public.profiles,
  public.categories,
  public.products,
  public.product_variants,
  public.basecamps,
  public.orders,
  public.order_items,
  public.payments
to service_role;

grant usage, select on all sequences in schema public to service_role;

-- Public catalog read (anon + authenticated)
grant select on table public.categories       to anon, authenticated;
grant select on table public.basecamps        to anon, authenticated;
grant select on table public.products         to anon, authenticated;
grant select on table public.product_variants to anon, authenticated;

-- Admin column-scoped updates (restricted to admins by RLS below)
grant update (price, compare_at_price) on table public.products         to authenticated;
grant update (stock)                   on table public.product_variants to authenticated;

-- Profiles: own read/update (full_name, phone ONLY; role is never updatable by authenticated)
grant select                      on table public.profiles to authenticated;
grant update (full_name, phone)   on table public.profiles to authenticated;

-- Orders, items, payments: read-only via PostgREST (all writes go through RPCs)
grant select on table public.orders      to authenticated;
grant select on table public.order_items to authenticated;
grant select on table public.payments    to authenticated;

-- ---------------------------------------------------------------------------
-- 3. RLS Policies (single permissive policy per role+command, initPlan SELECT wrappers)
-- ---------------------------------------------------------------------------

-- profiles
create policy profiles_select_own_or_admin
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or (select private.is_admin())
  );

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- categories & basecamps
create policy categories_select_public
  on public.categories
  for select
  to anon, authenticated
  using (true);

create policy basecamps_select_public
  on public.basecamps
  for select
  to anon, authenticated
  using (true);

-- products (disjoint anon vs authenticated policies so anon never evaluates private.is_admin)
create policy products_select_anon
  on public.products
  for select
  to anon
  using (is_active = true);

create policy products_select_authenticated
  on public.products
  for select
  to authenticated
  using (
    is_active = true
    or (select private.is_admin())
  );

create policy products_update_admin
  on public.products
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- product_variants
create policy product_variants_select_anon
  on public.product_variants
  for select
  to anon
  using (is_active = true);

create policy product_variants_select_authenticated
  on public.product_variants
  for select
  to authenticated
  using (
    is_active = true
    or (select private.is_admin())
  );

create policy product_variants_update_admin
  on public.product_variants
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- orders
create policy orders_select_own_or_admin
  on public.orders
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select private.is_admin())
  );

-- order_items
create policy order_items_select_own_or_admin
  on public.order_items
  for select
  to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1
      from public.orders o
      where o.id = order_id
        and o.user_id = (select auth.uid())
    )
  );

-- payments
create policy payments_select_own_or_admin
  on public.payments
  for select
  to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1
      from public.orders o
      where o.id = order_id
        and o.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Storage bucket: product-images (public read via object URL, service_role write only)
--    No broad storage.objects SELECT policy needed for public direct URLs; avoids public listing exposure.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/webp', 'image/jpeg', 'image/png', 'image/avif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- 5. Supabase Realtime on public.orders (PRD Section 7.5; RLS limits events)
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
