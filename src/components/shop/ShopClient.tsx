'use client';

import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { Category, CategorySlug, Product, ProductKind, RentalPeriod } from '@/types/domain';
import { CATEGORIES as STATIC_CATEGORIES, findVariantWithProduct } from '@/lib/data/catalog';
import {
  formatShortDate,
  parseJakartaIsoToParts,
  toJakartaIso,
  validateRentalPeriod,
} from '@/lib/rental/nights';
import { calculateOrderTotals, formatRupiah } from '@/lib/rental/pricing';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  buildStockFallbackMap,
  fetchAvailabilityMap,
  fetchCatalog,
} from '@/lib/supabase/queries';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCartStore, useUserCart } from '@/stores/cart';
import { PeriodPicker } from './PeriodPicker';
import { ProductCard } from './ProductCard';
import { EmptyOrErrorState, LoadingNotice, Notice } from '@/components/ui/Notice';
import BlurText from '@/components/reactbits/BlurText';
import GlareHover from '@/components/reactbits/GlareHover';
import SpotlightCard from '@/components/reactbits/SpotlightCard';
import AnimatedContent from '@/components/reactbits/AnimatedContent';

type KindFilter = 'all' | ProductKind;
type SortOption = 'default' | 'price-asc' | 'price-desc' | 'name-asc';

const spotlightStyle = {
  '--spotlight-card-surface': 'var(--surface)',
  '--spotlight-card-border': 'var(--line)',
  '--spotlight-card-shadow': 'none',
} as CSSProperties;

function parsePeriodFromQuery(from: string | null, to: string | null): RentalPeriod | null {
  if (!from || !to) return null;
  const start = parseJakartaIsoToParts(from);
  const end = parseJakartaIsoToParts(to);
  if (!start || !end) return null;
  const check = validateRentalPeriod(start.date, start.hour, end.date, end.hour);
  if (!check.valid) return null;
  return {
    pickupDate: start.date,
    pickupHour: start.hour,
    returnDate: end.date,
    returnHour: end.hour,
  };
}

function sortProducts(list: Product[], sort: SortOption): Product[] {
  if (sort === 'default') return list;
  const copy = [...list];
  if (sort === 'price-asc') return copy.sort((a, b) => a.price - b.price || a.sortOrder - b.sortOrder);
  if (sort === 'price-desc') return copy.sort((a, b) => b.price - a.price || a.sortOrder - b.sortOrder);
  return copy.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

interface ShopClientProps {
  initialCategories: Category[];
  initialProducts: Product[];
  initialError?: string | null;
}

export function ShopClient({
  initialCategories,
  initialProducts,
  initialError = null,
}: ShopClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const { user, hydrated: authHydrated } = useAuth();
  const cartHydrated = useCartStore((s) => s.hydrated);
  const hydrated = authHydrated && cartHydrated;

  const [categories, setCategories] = useState<Category[]>(
    initialCategories.length > 0 ? initialCategories : STATIC_CATEGORIES,
  );
  const [catalog, setCatalog] = useState<Product[]>(initialProducts);
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const [reloading, setReloading] = useState(false);

  const [rpcAvailability, setRpcAvailability] = useState<Record<string, number> | null>(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);
  const [availRetryTick, setAvailRetryTick] = useState(0);

  const userCart = useUserCart(user?.id ?? null);
  const setUserPeriod = useCartStore((s) => s.setPeriod);
  const setGuestPeriod = useCartStore((s) => s.setGuestPeriod);
  const addItem = useCartStore((s) => s.addItem);

  const categoryParam = searchParams.get('category') as CategorySlug | 'all' | null;
  const activeCategory: CategorySlug | 'all' =
    categoryParam && categories.some((c) => c.slug === categoryParam) ? categoryParam : 'all';
  const queryTextParam = searchParams.get('q') ?? '';
  const fromParam = searchParams.get('from');
  const toParam = searchParams.get('to');

  const [searchInput, setSearchInput] = useState(queryTextParam);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [periodPrompt, setPeriodPrompt] = useState(false);

  useEffect(() => {
    setSearchInput(queryTextParam);
  }, [queryTextParam]);

  // Sync valid URL ?from=...&to=... into cart store once hydrated (FR-SHOP-01).
  useEffect(() => {
    if (!hydrated) return;
    const fromUrl = parsePeriodFromQuery(fromParam, toParam);
    if (!fromUrl) return;
    const current = userCart.period;
    const isDifferent =
      !current ||
      current.pickupDate !== fromUrl.pickupDate ||
      current.pickupHour !== fromUrl.pickupHour ||
      current.returnDate !== fromUrl.returnDate ||
      current.returnHour !== fromUrl.returnHour;
    if (isDifferent) {
      if (user) {
        setUserPeriod(user.id, fromUrl);
      } else {
        setGuestPeriod(fromUrl);
      }
    }
  }, [hydrated, fromParam, toParam, user, userCart.period, setUserPeriod, setGuestPeriod]);

  const activePeriod = userCart.period ?? parsePeriodFromQuery(fromParam, toParam);
  const periodValidation = useMemo(() => {
    if (!activePeriod) return null;
    return validateRentalPeriod(
      activePeriod.pickupDate,
      activePeriod.pickupHour,
      activePeriod.returnDate,
      activePeriod.returnHour,
    );
  }, [activePeriod]);

  const hasValidPeriod = Boolean(periodValidation?.valid);
  const activeNights = periodValidation?.valid && periodValidation.nights ? periodValidation.nights : 1;

  const activeFromIso =
    hasValidPeriod && activePeriod
      ? toJakartaIso(activePeriod.pickupDate, activePeriod.pickupHour)
      : null;
  const activeToIso =
    hasValidPeriod && activePeriod
      ? toJakartaIso(activePeriod.returnDate, activePeriod.returnHour)
      : null;

  // Fetch live per-variant availability from Supabase RPC whenever period changes (FR-SHOP-01).
  useEffect(() => {
    if (!activeFromIso || !activeToIso) {
      setRpcAvailability(null);
      setAvailError(null);
      setAvailLoading(false);
      return;
    }

    let active = true;
    setAvailLoading(true);
    setAvailError(null);

    void fetchAvailabilityMap(supabase, activeFromIso, activeToIso)
      .then((map) => {
        if (!active) return;
        setRpcAvailability(map);
        setAvailLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setAvailError(
          err instanceof Error ? err.message : 'Gagal memeriksa ketersediaan barang.',
        );
        setAvailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [supabase, activeFromIso, activeToIso, availRetryTick]);

  const reloadCatalog = useCallback(async () => {
    setReloading(true);
    setLoadError(null);
    try {
      const res = await fetchCatalog(supabase);
      setCategories(res.categories.length > 0 ? res.categories : STATIC_CATEGORIES);
      setCatalog(res.products);
      if (activeFromIso && activeToIso) {
        const map = await fetchAvailabilityMap(supabase, activeFromIso, activeToIso);
        setRpcAvailability(map);
        setAvailError(null);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat katalog dari server.');
    } finally {
      setReloading(false);
    }
  }, [supabase, activeFromIso, activeToIso]);

  const stockFallbackMap = useMemo(() => buildStockFallbackMap(catalog), [catalog]);
  const availabilityMap = useMemo(() => {
    if (hasValidPeriod && rpcAvailability) return rpcAvailability;
    return stockFallbackMap;
  }, [hasValidPeriod, rpcAvailability, stockFallbackMap]);

  const cartQtyByVariant = useMemo(() => {
    const map: Record<string, number> = {};
    for (const line of userCart.lines) {
      map[line.variantId] = (map[line.variantId] ?? 0) + line.quantity;
    }
    return map;
  }, [userCart.lines]);

  // Real-time cart summary for desktop sidebar & mobile sticky bottom bar
  const cartSummary = useMemo(() => {
    if (!user || user.role !== 'customer' || userCart.lines.length === 0) {
      return { count: 0, total: 0 };
    }
    const priced = userCart.lines
      .map((line) => {
        const found = findVariantWithProduct(catalog, line.variantId);
        if (!found) return null;
        return { kind: found.product.kind, unitPrice: found.product.price, quantity: line.quantity };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const count = priced.reduce((sum, l) => sum + l.quantity, 0);
    const totals = calculateOrderTotals(priced, activeNights, 0);
    return { count, total: totals.total };
  }, [user, userCart.lines, catalog, activeNights]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of catalog) {
      if (!p.isActive) continue;
      counts[p.categorySlug] = (counts[p.categorySlug] ?? 0) + 1;
    }
    return counts;
  }, [catalog]);

  const kindCounts = useMemo(() => {
    let rental = 0;
    let sale = 0;
    for (const p of catalog) {
      if (!p.isActive) continue;
      if (p.kind === 'sale') sale += 1;
      else rental += 1;
    }
    return { rental, sale };
  }, [catalog]);

  function updateUrl(updates: { category?: string | null; q?: string | null; period?: RentalPeriod | null }) {
    const params = new URLSearchParams(searchParams.toString());
    if (updates.category !== undefined) {
      if (!updates.category || updates.category === 'all') {
        params.delete('category');
      } else {
        params.set('category', updates.category);
      }
    }
    if (updates.q !== undefined) {
      if (!updates.q || !updates.q.trim()) {
        params.delete('q');
      } else {
        params.set('q', updates.q.trim());
      }
    }
    if (updates.period !== undefined) {
      if (!updates.period) {
        params.delete('from');
        params.delete('to');
      } else {
        params.set('from', toJakartaIso(updates.period.pickupDate, updates.period.pickupHour));
        params.set('to', toJakartaIso(updates.period.returnDate, updates.period.returnHour));
      }
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function handleResetFilters() {
    setSearchInput('');
    setKindFilter('all');
    setOnlyAvailable(false);
    setSortBy('default');
    updateUrl({ category: 'all', q: '' });
  }

  function handleApplyPeriod(period: RentalPeriod) {
    if (user) {
      setUserPeriod(user.id, period);
    } else {
      setGuestPeriod(period);
    }
    setPeriodPrompt(false);
    updateUrl({ period });
  }

  function handleClearPeriod() {
    if (user) {
      setUserPeriod(user.id, null);
    } else {
      setGuestPeriod(null);
    }
    updateUrl({ period: null });
  }

  function handleNeedLogin() {
    const qs = searchParams.toString();
    const currentUrl = qs ? `${pathname}?${qs}` : pathname;
    router.push(`/login?next=${encodeURIComponent(currentUrl)}`);
  }

  function handleNeedPeriod() {
    setPeriodPrompt(true);
    document.getElementById('periode')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function handleAdd(variantId: string, quantity: number, maxAvailable: number, label: string) {
    if (!user) {
      handleNeedLogin();
      return;
    }
    if (user.role === 'admin') {
      setStatusMessage('Akun admin hanya untuk mengelola pesanan dan stok. Masuk sebagai pelanggan untuk memesan.');
      return;
    }
    const result = addItem(user.id, variantId, quantity, maxAvailable);
    if (result.added > 0) {
      setStatusMessage(
        `${label} (${result.added}) ditambahkan ke keranjang.${result.capped ? ' Jumlah sudah mencapai batas stok tersedia.' : ''}`,
      );
    } else {
      setStatusMessage(`Jumlah ${label} di keranjang sudah mencapai batas stok tersedia.`);
    }
  }

  const normalizedSearch = searchInput.trim().toLowerCase();
  const filteredProducts = useMemo(() => {
    const base = catalog.filter((p) => {
      if (!p.isActive) return false;
      if (activeCategory !== 'all' && p.categorySlug !== activeCategory) return false;
      if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
      if (onlyAvailable) {
        const totalAvail = p.variants.reduce((sum, v) => sum + (availabilityMap[v.id] ?? v.stock), 0);
        if (totalAvail <= 0) return false;
      }
      if (normalizedSearch) {
        const matchName = p.name.toLowerCase().includes(normalizedSearch);
        const matchVariant = p.variants.some((v) => v.name.toLowerCase().includes(normalizedSearch));
        const matchSpec = p.shortSpec.toLowerCase().includes(normalizedSearch);
        if (!matchName && !matchVariant && !matchSpec) return false;
      }
      return true;
    });
    return sortProducts(base, sortBy);
  }, [catalog, activeCategory, kindFilter, onlyAvailable, availabilityMap, normalizedSearch, sortBy]);

  const hasActiveFilters =
    activeCategory !== 'all' ||
    normalizedSearch.length > 0 ||
    kindFilter !== 'all' ||
    onlyAvailable ||
    sortBy !== 'default';

  const detailQuery = useMemo(() => {
    if (!activePeriod || !hasValidPeriod) return '';
    const p = new URLSearchParams();
    p.set('from', toJakartaIso(activePeriod.pickupDate, activePeriod.pickupHour));
    p.set('to', toJakartaIso(activePeriod.returnDate, activePeriod.returnHour));
    return `?${p.toString()}`;
  }, [activePeriod, hasValidPeriod]);

  const groupedByCategory = useMemo(() => {
    return categories
      .map((cat) => ({
        category: cat,
        items: filteredProducts.filter((p) => p.categorySlug === cat.slug),
      }))
      .filter((g) => g.items.length > 0);
  }, [categories, filteredProducts]);

  // Real spotlight products drawn from live catalog (auto-reflect admin price changes!)
  const promoSpeaker = catalog.find((p) => p.slug === 'speaker-portable');
  const flagshipTent = catalog.find((p) => p.slug === 'tenda-4p-dl');
  const showSpotlights = !hasActiveFilters && !loadError && !reloading && promoSpeaker && flagshipTent;

  return (
    <main id="main" className={`flex-1 ${cartSummary.count > 0 ? 'pb-28 lg:pb-20' : 'pb-20'}`}>
      {/* 1. Compact editorial catalog banner echoing landing hero language */}
      <div className="wrap pt-4 sm:pt-5">
        <div className="relative isolate overflow-hidden rounded-[22px] border border-line bg-panel-scrim px-5 pt-9 pb-14 text-white sm:px-9 sm:pt-11 sm:pb-16">
          <Image
            src="/img/products/tenda-4p-dl-lwy4.webp"
            alt=""
            fill
            priority
            sizes="(max-width: 1200px) 100vw, 1200px"
            className="object-cover object-[50%_58%]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(105deg, rgba(var(--panel-scrim-rgb), 0.88) 0%, rgba(var(--panel-scrim-rgb), 0.78) 55%, rgba(var(--panel-scrim-rgb), 0.74) 100%)',
            }}
          />

          <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-[56ch]">
              <div className="mb-1.5 text-xs sm:text-sm font-semibold text-panel-kicker">
                <BlurText
                  text={`Basecamp Pasir Koja · ${catalog.length} barang dalam ${categories.length} kategori`}
                  animateBy="words"
                  delay={45}
                  blur={5}
                  distance={10}
                  trigger="load"
                />
              </div>
              <h1 className="m-0 text-[clamp(2rem,1.4rem+2.3vw,3.15rem)] text-white leading-[1.08]">
                Katalog sewa
              </h1>
              <p className="mt-2 mb-0 text-sm sm:text-base text-panel-sub">
                Pilih jadwal ambil dan kembali untuk melihat sisa unit per varian secara langsung.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              {hasValidPeriod && activePeriod ? (
                <span className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-panel-dark/90 px-3.5 py-2 text-white num">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ok" />
                  {formatShortDate(activePeriod.pickupDate)} - {formatShortDate(activePeriod.returnDate)} ({activeNights} malam)
                  {availLoading ? ' · Memeriksa stok...' : ''}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-xl border border-white/25 bg-panel-scrim/80 px-3.5 py-2 text-white">
                  Menampilkan total stok · Belum pilih tanggal
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Floating PeriodPicker bridging banner onto clean white page ground */}
      <div className="wrap relative z-[25] -mt-8 sm:-mt-9">
        <div className="rounded-2xl" style={{ boxShadow: 'var(--shadow)' }}>
          <PeriodPicker
            value={activePeriod}
            onApply={handleApplyPeriod}
            onClear={handleClearPeriod}
          />
        </div>

        {availError && (
          <Notice tone="err" className="mt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0">
                Stok untuk tanggal ini belum bisa diperbarui: {availError}
              </p>
              <button
                type="button"
                onClick={() => setAvailRetryTick((t) => t + 1)}
                className="btn btn-sm"
              >
                Coba lagi
              </button>
            </div>
          </Notice>
        )}

        {periodPrompt && !hasValidPeriod && (
          <Notice tone="warn" className="mt-3.5">
            <p className="m-0">
              Pilih tanggal ambil dan tanggal kembali terlebih dahulu lalu tekan{' '}
              <strong>Cek ketersediaan</strong> sebelum menambahkan barang ke keranjang.
            </p>
          </Notice>
        )}

        {statusMessage && (
          <Notice tone="ok" className="mt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0">{statusMessage}</p>
              {user?.role === 'customer' && (
                <Link
                  href="/cart"
                  className="font-semibold text-brand underline underline-offset-3 whitespace-nowrap"
                >
                  Lihat keranjang ({cartSummary.count})
                </Link>
              )}
            </div>
          </Notice>
        )}
      </div>

      {/* 3. Mobile & Tablet (< lg) sticky visual category thumbnail strip + search */}
      <div className="lg:hidden sticky top-[64px] md:top-[72px] z-20 mt-5 border-y border-line bg-bg">
        <div className="wrap grid gap-2.5 py-3">
          <nav aria-label="Filter kategori (ponsel)" className="overflow-x-auto pb-0.5">
            <ul className="m-0 flex list-none gap-2 p-0">
              <li>
                <button
                  type="button"
                  onClick={() => updateUrl({ category: 'all' })}
                  aria-pressed={activeCategory === 'all'}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold whitespace-nowrap ${
                    activeCategory === 'all'
                      ? 'border-brand bg-brand text-on-brand'
                      : 'border-line bg-surface text-ink hover:border-brand'
                  }`}
                >
                  Semua ({catalog.length})
                </button>
              </li>
              {categories.map((cat) => {
                const isSelected = activeCategory === cat.slug;
                return (
                  <li key={cat.slug}>
                    <button
                      type="button"
                      onClick={() => updateUrl({ category: cat.slug })}
                      aria-pressed={isSelected}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border pl-1.5 pr-3 text-sm font-semibold whitespace-nowrap ${
                        isSelected
                          ? 'border-brand bg-brand text-on-brand'
                          : 'border-line bg-surface text-ink hover:border-brand'
                      }`}
                    >
                      <Image
                        src={cat.imagePath}
                        alt=""
                        width={64}
                        height={64}
                        sizes="28px"
                        className="h-7 w-7 rounded-lg object-cover bg-surface-2 shrink-0"
                      />
                      <span>{cat.name}</span>
                      <span
                        className={`text-xs num ${
                          isSelected ? 'text-on-brand/85' : 'text-muted'
                        }`}
                      >
                        {categoryCounts[cat.slug] ?? 0}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center">
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                updateUrl({ q: searchInput });
              }}
            >
              <label htmlFor="shop-search-mobile" className="sr-only">
                Cari nama barang
              </label>
              <input
                id="shop-search-mobile"
                type="search"
                placeholder="Cari barang (mis. tenda, kompor)"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  updateUrl({ q: e.target.value });
                }}
                className="input-control !min-h-[44px] text-sm"
              />
            </form>

            <label className="sr-only" htmlFor="shop-sort-mobile">
              Urutkan katalog
            </label>
            <select
              id="shop-sort-mobile"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="input-control !min-h-[44px] !w-auto max-w-[140px] text-xs font-semibold"
            >
              <option value="default">Urut: Default</option>
              <option value="price-asc">Termurah</option>
              <option value="price-desc">Termahal</option>
              <option value="name-asc">Nama A-Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Main two-column storefront layout (sticky desktop filter rail + spacious 3-col catalog grid) */}
      <div className="wrap pt-7 lg:pt-9 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* Desktop sticky left filter sidebar */}
        <aside
          aria-label="Filter dan navigasi katalog"
          className="hidden lg:grid gap-5 sticky top-[92px]"
        >
          {/* Search box */}
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              updateUrl({ q: searchInput });
            }}
            className="grid gap-1.5"
          >
            <label htmlFor="shop-search" className="text-xs font-bold text-ink">
              Cari barang
            </label>
            <input
              id="shop-search"
              type="search"
              placeholder="Tenda, carrier, kompor..."
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                updateUrl({ q: e.target.value });
              }}
              className="input-control !min-h-[44px] text-sm"
            />
          </form>

          {/* Category list with real thumbnails */}
          <nav aria-label="Filter kategori" className="rounded-2xl border border-line bg-surface p-2.5">
            <p className="m-0 px-2.5 pt-1 pb-2 text-xs font-bold text-muted">Kategori</p>
            <ul className="m-0 grid list-none gap-1 p-0">
              <li>
                <button
                  type="button"
                  onClick={() => updateUrl({ category: 'all' })}
                  aria-pressed={activeCategory === 'all'}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm font-semibold ${
                    activeCategory === 'all'
                      ? 'bg-brand text-on-brand'
                      : 'text-ink hover:bg-surface-2 hover:text-brand'
                  }`}
                >
                  <span>Semua</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-xs num ${
                      activeCategory === 'all'
                        ? 'bg-white/20 text-on-brand'
                        : 'bg-surface-2 text-muted'
                    }`}
                  >
                    {catalog.length}
                  </span>
                </button>
              </li>
              {categories.map((cat) => {
                const isSelected = activeCategory === cat.slug;
                return (
                  <li key={cat.slug}>
                    <button
                      type="button"
                      onClick={() => updateUrl({ category: cat.slug })}
                      aria-pressed={isSelected}
                      className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm font-semibold ${
                        isSelected
                          ? 'bg-brand-tint text-brand ring-1 ring-inset ring-brand/35'
                          : 'text-ink hover:bg-surface-2 hover:text-brand'
                      }`}
                    >
                      <Image
                        src={cat.imagePath}
                        alt=""
                        width={64}
                        height={64}
                        sizes="32px"
                        className="h-8 w-8 rounded-lg object-cover bg-surface-2 shrink-0"
                      />
                      <span className="min-w-0 flex-1 truncate">{cat.name}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-xs num ${
                          isSelected ? 'bg-surface text-brand' : 'bg-surface-2 text-muted'
                        }`}
                      >
                        {categoryCounts[cat.slug] ?? 0}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Kind filter + availability toggle */}
          <div className="grid gap-4 rounded-2xl border border-line bg-surface p-4">
            <fieldset className="m-0 border-0 p-0 grid gap-1.5">
              <legend className="mb-1.5 text-xs font-bold text-muted">Jenis barang</legend>
              {(
                [
                  { value: 'all', label: `Semua (${catalog.length})` },
                  { value: 'rental', label: `Sewa / malam (${kindCounts.rental})` },
                  { value: 'sale', label: `Beli baru (${kindCounts.sale})` },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.value}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-1.5 text-sm text-ink hover:bg-surface-2"
                >
                  <input
                    type="radio"
                    name="kindFilter"
                    value={opt.value}
                    checked={kindFilter === opt.value}
                    onChange={() => setKindFilter(opt.value)}
                    className="h-4 w-4 accent-brand"
                  />
                  <span className={kindFilter === opt.value ? 'font-semibold text-brand' : ''}>
                    {opt.label}
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="border-t border-line pt-3">
              <label className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  checked={onlyAvailable}
                  onChange={(e) => setOnlyAvailable(e.target.checked)}
                  className="h-4 w-4 accent-brand"
                />
                <span>Hanya yang tersedia</span>
              </label>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="btn btn-sm btn-plain w-full justify-center"
              >
                Atur ulang filter
              </button>
            )}
          </div>

          {/* Live running cart summary inside sidebar (customer with items only) */}
          {cartSummary.count > 0 && (
            <div className="rounded-2xl border border-brand/30 bg-brand-tint p-4">
              <p className="m-0 text-xs font-bold text-brand">Keranjang Anda</p>
              <p className="mt-1 mb-0 font-head text-lg font-bold text-ink num">
                {formatRupiah(cartSummary.total)}
              </p>
              <p className="m-0 text-xs text-muted num">
                {cartSummary.count} item · {hasValidPeriod ? `${activeNights} malam` : 'estimasi 1 malam'}
              </p>
              <Link href="/cart" className="btn btn-primary btn-sm w-full mt-3">
                Buka keranjang
              </Link>
            </div>
          )}
        </aside>

        {/* Main catalog content column */}
        <div className="min-w-0 grid gap-8">
          {/* Two editorial real-catalog spotlight cards when browsing unfiltered Semua */}
          {showSpotlights && (
            <AnimatedContent
              trigger="mount"
              distance={16}
              duration={0.5}
              stagger={0.08}
              className="grid gap-4 md:grid-cols-2"
            >
              {/* Promo highlight: Speaker Portable (live from catalog) */}
              <GlareHover
                width="100%"
                height="100%"
                borderRadius="18px"
                borderColor="var(--line)"
                glareColor="var(--hero-accent)"
                glareOpacity={0.32}
                glareAngle={-36}
                glareSize={36}
                className="!grid !place-items-stretch w-full"
              >
                <Link
                  href={`/shop/${promoSpeaker.slug}${detailQuery}`}
                  className="group grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[108px_minmax(0,1fr)] items-center gap-3.5 sm:gap-4 rounded-[18px] bg-panel-dark p-3.5 sm:p-4 text-white no-underline"
                >
                  <div className="h-[84px] w-[84px] sm:h-[108px] sm:w-[108px] overflow-hidden rounded-xl bg-white/10">
                    <Image
                      src={promoSpeaker.imagePath}
                      alt={promoSpeaker.name}
                      width={240}
                      height={240}
                      sizes="108px"
                      className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-white/12 px-2 py-0.5 text-[0.72rem] font-bold text-panel-kicker">
                      {promoSpeaker.compareAtPrice && promoSpeaker.compareAtPrice > promoSpeaker.price
                        ? `Hemat ${formatRupiah(promoSpeaker.compareAtPrice - promoSpeaker.price)}`
                        : 'Pilihan hiburan'}
                    </span>
                    <p className="mt-1.5 mb-0.5 font-head text-lg font-bold text-white leading-tight">
                      {promoSpeaker.name}
                    </p>
                    <p className="m-0 text-xs text-panel-sub line-clamp-1">
                      {promoSpeaker.shortSpec}
                    </p>
                    <p className="mt-2 mb-0 font-head text-base font-bold text-white num">
                      {promoSpeaker.compareAtPrice !== null && (
                        <s className="mr-1.5 font-body text-xs font-normal text-panel-kicker">
                          {formatRupiah(promoSpeaker.compareAtPrice)}
                        </s>
                      )}
                      {formatRupiah(promoSpeaker.price)}
                      <span className="font-body text-xs font-normal text-panel-sub"> / malam</span>
                    </p>
                  </div>
                </Link>
              </GlareHover>

              {/* Multi-variant flagship highlight: Tenda 4P Double Layer */}
              <SpotlightCard
                theme="light"
                spotlightColor="var(--brand)"
                intensity={0.26}
                borderGlow={0.8}
                spotlightSize={260}
                flare={false}
                className="!rounded-[18px] !p-0"
                style={spotlightStyle}
              >
                <Link
                  href={`/shop/${flagshipTent.slug}${detailQuery}`}
                  className="group grid h-full grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[108px_minmax(0,1fr)] items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 text-ink no-underline"
                >
                  <div className="grid h-[84px] w-[84px] sm:h-[108px] sm:w-[108px] grid-cols-2 gap-1 overflow-hidden rounded-xl bg-surface-2">
                    <Image
                      src="/img/products/tenda-4p-dl.webp"
                      alt="Tendaki Borneo 4"
                      width={160}
                      height={240}
                      sizes="54px"
                      className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105"
                    />
                    <Image
                      src="/img/products/tenda-4p-dl-lwy4.webp"
                      alt="Compass LWY 4"
                      width={160}
                      height={240}
                      sizes="54px"
                      className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-brand-tint px-2 py-0.5 text-[0.72rem] font-bold text-brand">
                      2 pilihan model
                    </span>
                    <p className="mt-1.5 mb-0.5 font-head text-lg font-bold text-ink leading-tight group-hover:text-brand">
                      {flagshipTent.name}
                    </p>
                    <p className="m-0 text-xs text-muted line-clamp-1">
                      Tendaki Borneo 4 &amp; Compass LWY 4
                    </p>
                    <p className="mt-2 mb-0 font-head text-base font-bold text-brand num">
                      {formatRupiah(flagshipTent.price)}
                      <span className="font-body text-xs font-normal text-muted"> / malam</span>
                    </p>
                  </div>
                </Link>
              </SpotlightCard>
            </AnimatedContent>
          )}

          {/* Result count & sort bar (desktop) + quick mobile filter pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-ink num">
                Menampilkan {filteredProducts.length} barang
              </span>
              {activeCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => updateUrl({ category: 'all' })}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand-tint px-3 text-xs font-semibold text-brand hover:bg-brand hover:text-on-brand"
                >
                  {categories.find((c) => c.slug === activeCategory)?.name} ×
                </button>
              )}
              {kindFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setKindFilter('all')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand-tint px-3 text-xs font-semibold text-brand hover:bg-brand hover:text-on-brand"
                >
                  {kindFilter === 'sale' ? 'Beli baru' : 'Sewa'} ×
                </button>
              )}
              {onlyAvailable && (
                <button
                  type="button"
                  onClick={() => setOnlyAvailable(false)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand-tint px-3 text-xs font-semibold text-brand hover:bg-brand hover:text-on-brand"
                >
                  Tersedia saja ×
                </button>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-2">
              <label htmlFor="shop-sort-desktop" className="text-xs font-semibold text-muted">
                Urutkan
              </label>
              <select
                id="shop-sort-desktop"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="input-control !min-h-[44px] !w-auto text-sm font-medium"
              >
                <option value="default">Urutan kategori</option>
                <option value="price-asc">Harga termurah</option>
                <option value="price-desc">Harga termahal</option>
                <option value="name-asc">Nama A - Z</option>
              </select>
            </div>

            {/* Mobile compact kind + availability toggles */}
            <div className="flex lg:hidden flex-wrap items-center gap-2 w-full">
              <button
                type="button"
                aria-pressed={kindFilter === 'sale'}
                onClick={() => setKindFilter((k) => (k === 'sale' ? 'all' : 'sale'))}
                className={`inline-flex min-h-[44px] items-center rounded-lg border px-3 text-xs font-semibold ${
                  kindFilter === 'sale'
                    ? 'border-brand bg-brand-tint text-brand'
                    : 'border-line bg-surface text-ink'
                }`}
              >
                Barang beli ({kindCounts.sale})
              </button>
              <button
                type="button"
                aria-pressed={onlyAvailable}
                onClick={() => setOnlyAvailable((v) => !v)}
                className={`inline-flex min-h-[44px] items-center rounded-lg border px-3 text-xs font-semibold ${
                  onlyAvailable
                    ? 'border-brand bg-brand-tint text-brand'
                    : 'border-line bg-surface text-ink'
                }`}
              >
                Hanya tersedia
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-[44px] items-center px-2 text-xs font-semibold text-brand underline"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Product grid / states */}
          {loadError ? (
            <EmptyOrErrorState
              title="Katalog gagal dimuat"
              description={loadError}
              action={
                <button
                  type="button"
                  className="btn"
                  disabled={reloading}
                  onClick={() => void reloadCatalog()}
                >
                  {reloading ? 'Memuat ulang...' : 'Coba muat ulang'}
                </button>
              }
            />
          ) : reloading && catalog.length === 0 ? (
            <div>
              <LoadingNotice message="Memuat katalog dan ketersediaan barang..." />
              <div
                className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
                aria-hidden="true"
              >
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-[340px] rounded-2xl bg-surface-2" />
                ))}
              </div>
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyOrErrorState
              title="Tidak ada barang yang cocok"
              description="Coba ganti kata kunci pencarian atau pilih kategori Semua untuk melihat seluruh katalog."
              action={
                <button type="button" className="btn btn-primary" onClick={handleResetFilters}>
                  Atur ulang filter
                </button>
              }
            />
          ) : sortBy !== 'default' ? (
            /* Flat sorted view across filtered products */
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  availabilityMap={availabilityMap}
                  cartQtyByVariant={cartQtyByVariant}
                  hasValidPeriod={hasValidPeriod}
                  nights={activeNights}
                  isGuest={!user}
                  onAdd={handleAdd}
                  onNeedLogin={handleNeedLogin}
                  onNeedPeriod={handleNeedPeriod}
                  detailQuery={detailQuery}
                />
              ))}
            </div>
          ) : (
            /* Editorial grouped-by-category view */
            <div className="grid gap-12">
              {groupedByCategory.map(({ category, items }) => {
                const sectionMinPrice = Math.min(...items.map((i) => i.price));
                return (
                  <section
                    key={category.slug}
                    id={category.slug}
                    aria-labelledby={`h-${category.slug}`}
                  >
                    <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <h2
                            id={`h-${category.slug}`}
                            className="m-0 text-[clamp(1.45rem,1.2rem+0.9vw,1.9rem)]"
                          >
                            {category.name}
                          </h2>
                          <span className="rounded-md bg-surface-2 border border-line px-2 py-0.5 text-xs font-semibold text-muted num">
                            {items.length} barang
                          </span>
                        </div>
                        <p className="mt-1 mb-0 text-sm text-muted">{category.summary}</p>
                      </div>
                      <span className="text-xs font-semibold text-brand num">
                        Mulai {formatRupiah(sectionMinPrice)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
                      {items.map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          availabilityMap={availabilityMap}
                          cartQtyByVariant={cartQtyByVariant}
                          hasValidPeriod={hasValidPeriod}
                          nights={activeNights}
                          isGuest={!user}
                          onAdd={handleAdd}
                          onNeedLogin={handleNeedLogin}
                          onNeedPeriod={handleNeedPeriod}
                          detailQuery={detailQuery}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 5. Mobile floating bottom cart bar (only when logged-in customer has items) */}
      {cartSummary.count > 0 && (
        <div
          className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 py-3"
          style={{ boxShadow: '0 -8px 24px -12px rgb(16 28 47 / 0.16)' }}
        >
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="m-0 text-xs text-muted num">
                {cartSummary.count} item · {hasValidPeriod ? `${activeNights} malam` : '1 malam'}
              </p>
              <p className="m-0 font-head text-base font-bold text-ink num">
                {formatRupiah(cartSummary.total)}
              </p>
            </div>
            <Link href="/cart" className="btn btn-primary btn-sm px-5 shrink-0">
              Lihat keranjang
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
