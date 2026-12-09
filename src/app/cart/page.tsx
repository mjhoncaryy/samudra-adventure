'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import type { Product, RentalPeriod } from '@/types/domain';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { EmptyOrErrorState, LoadingNotice } from '@/components/ui/Notice';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { PeriodPicker } from '@/components/shop/PeriodPicker';
import { StepProgress } from '@/components/ui/StepProgress';
import AnimatedContent from '@/components/reactbits/AnimatedContent';
import { findVariantWithProduct } from '@/lib/data/catalog';
import { formatHourSlot } from '@/lib/rental/config';
import { formatJakartaDate, toJakartaIso, validateRentalPeriod } from '@/lib/rental/nights';
import { calculateLineTotal, calculateOrderTotals, formatRupiah } from '@/lib/rental/pricing';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  buildStockFallbackMap,
  fetchAvailabilityMap,
  fetchCatalog,
} from '@/lib/supabase/queries';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCartStore, useUserCart } from '@/stores/cart';
import { notify } from '@/stores/notify';

export default function CartPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user, hydrated: authHydrated } = useAuth();
  const cartHydrated = useCartStore((s) => s.hydrated);
  const hydrated = authHydrated && cartHydrated;

  const [catalog, setCatalog] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [availabilityMap, setAvailabilityMap] = useState<Record<string, number>>({});
  const [availLoading, setAvailLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCatalogData = useCallback(async () => {
    setCatalogLoading(true);
    setLoadError(null);
    try {
      const { products } = await fetchCatalog(supabase);
      setCatalog(products);
      setAvailabilityMap((prev) =>
        Object.keys(prev).length > 0 ? prev : buildStockFallbackMap(products),
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data katalog.');
    } finally {
      setCatalogLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadCatalogData();
  }, [loadCatalogData]);

  const cart = useUserCart(user?.id ?? null);
  const setPeriod = useCartStore((s) => s.setPeriod);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  const [editingDates, setEditingDates] = useState(false);
  const lastCartAlertRef = useRef<string>('');

  useEffect(() => {
    document.title = 'Keranjang | Samudra Adventure';
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace('/login?next=/cart');
    } else if (user.role === 'admin') {
      router.replace('/admin/orders');
    }
  }, [hydrated, user, router]);

  const periodCheck = useMemo(() => {
    if (!cart.period) return null;
    return validateRentalPeriod(
      cart.period.pickupDate,
      cart.period.pickupHour,
      cart.period.returnDate,
      cart.period.returnHour,
    );
  }, [cart.period]);

  const hasValidPeriod = Boolean(periodCheck?.valid && periodCheck.pickupAt && periodCheck.nights);
  const nights = periodCheck?.valid && periodCheck.nights ? periodCheck.nights : 1;

  const fromIso =
    hasValidPeriod && cart.period
      ? toJakartaIso(cart.period.pickupDate, cart.period.pickupHour)
      : null;
  const toIso =
    hasValidPeriod && cart.period
      ? toJakartaIso(cart.period.returnDate, cart.period.returnHour)
      : null;

  useEffect(() => {
    if (!fromIso || !toIso) {
      setAvailabilityMap(buildStockFallbackMap(catalog));
      return;
    }
    let cancelled = false;
    setAvailLoading(true);
    setLoadError(null);
    void fetchAvailabilityMap(supabase, fromIso, toIso)
      .then((map) => {
        if (!cancelled) setAvailabilityMap(map);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Gagal mengecek ketersediaan stok.';
          setLoadError(msg);
          notify.toast({ tone: 'err', title: 'Stok gagal dicek', message: msg });
        }
      })
      .finally(() => {
        if (!cancelled) setAvailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, catalog, fromIso, toIso]);

  const resolvedLines = useMemo(() => {
    return cart.lines
      .map((line) => {
        const found = findVariantWithProduct(catalog, line.variantId);
        if (!found) return null;
        const available = availabilityMap[line.variantId] ?? found.variant.stock;
        const exceeds = line.quantity > available;
        const lineTotal = calculateLineTotal(found.product.kind, found.product.price, line.quantity, nights);
        return {
          ...line,
          product: found.product,
          variant: found.variant,
          available,
          exceeds,
          lineTotal,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart.lines, catalog, availabilityMap, nights]);

  const conflictingLines = resolvedLines.filter((l) => l.exceeds);
  const totals = calculateOrderTotals(
    resolvedLines.map((l) => ({
      kind: l.product.kind,
      unitPrice: l.product.price,
      quantity: l.quantity,
    })),
    nights,
    0,
  );

  const canCheckout =
    hydrated &&
    !catalogLoading &&
    !availLoading &&
    !loadError &&
    resolvedLines.length > 0 &&
    hasValidPeriod &&
    conflictingLines.length === 0;

  const conflictKey = conflictingLines.map((l) => `${l.variantId}:${l.quantity}/${l.available}`).join(',');
  useEffect(() => {
    if (!hydrated || !user || user.role === 'admin' || catalogLoading || availLoading || resolvedLines.length === 0) {
      lastCartAlertRef.current = '';
      return;
    }
    const nextKey = conflictKey ? `conflict:${conflictKey}` : !hasValidPeriod ? 'invalid-period' : '';
    if (nextKey === lastCartAlertRef.current) return;
    lastCartAlertRef.current = nextKey;
    if (conflictingLines.length > 0) {
      notify.toast({
        tone: 'err',
        title: `${conflictingLines.length} barang melebihi stok tersedia`,
        message: 'Kurangi jumlahnya, hapus barang, atau ubah tanggal sebelum lanjut ke checkout.',
      });
    } else if (!hasValidPeriod) {
      notify.toast({
        tone: 'warn',
        title: 'Tanggal sewa belum valid',
        message: 'Pilih tanggal ambil dan kembali sebelum melanjutkan.',
      });
    }
  }, [hydrated, user, catalogLoading, availLoading, resolvedLines.length, conflictKey, conflictingLines.length, hasValidPeriod]);

  function handleApplyPeriod(period: RentalPeriod) {
    if (!user) return;
    setPeriod(user.id, period);
    setEditingDates(false);
    notify.toast({
      tone: 'ok',
      message: 'Tanggal sewa diperbarui dan ketersediaan dicek ulang.',
    });
  }

  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap flex-1 py-8 pb-16">
        {!hydrated || !user || user.role === 'admin' || catalogLoading ? (
          <LoadingNotice message="Memuat keranjang Anda..." />
        ) : loadError && catalog.length === 0 ? (
          <div className="mx-auto max-w-lg py-6">
            <EmptyOrErrorState
              title="Gagal memuat keranjang"
              description={loadError}
              action={
                <button type="button" onClick={() => void loadCatalogData()} className="btn btn-primary">
                  Coba lagi
                </button>
              }
            />
          </div>
        ) : resolvedLines.length === 0 ? (
          <div className="mx-auto max-w-lg py-6">
            <h1 className="mb-4 text-[clamp(2rem,1.4rem+2vw,2.75rem)]">Keranjang</h1>
            <EmptyOrErrorState
              title="Keranjang masih kosong"
              description="Pilih tanggal sewa di katalog, lalu tambahkan perlengkapan yang Anda butuhkan."
              action={
                <Link href="/shop" className="btn btn-primary">
                  Buka katalog
                </Link>
              }
            />
          </div>
        ) : (
          <AnimatedContent trigger="mount" distance={14} duration={0.4} className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_370px]">
            <div className="min-w-0">
              <StepProgress current={1} />

              <h1 className="mb-5 text-[clamp(2rem,1.4rem+2vw,2.75rem)]">Keranjang</h1>

              {/* Rental period section with inline re-check (FR-CART-04) */}
              <section
                aria-labelledby="period-title"
                className="rounded-xl border border-line bg-surface p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <h2 id="period-title" className="m-0 text-xl">
                    Periode sewa
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingDates((v) => !v)}
                    aria-expanded={editingDates}
                    className="min-h-[44px] px-2 text-sm font-semibold text-brand underline underline-offset-3 hover:text-brand-hover"
                  >
                    {editingDates ? 'Tutup editor' : 'Ubah tanggal'}
                  </button>
                </div>

                {!editingDates && hasValidPeriod && cart.period ? (
                  <p className="m-0 text-sm sm:text-base">
                    <strong>
                      {nights} malam{periodCheck?.isSameDay ? ' (hari yang sama)' : ''}
                    </strong>
                    : {formatJakartaDate(cart.period.pickupDate)} pukul{' '}
                    {formatHourSlot(cart.period.pickupHour)} sampai{' '}
                    {formatJakartaDate(cart.period.returnDate)} pukul{' '}
                    {formatHourSlot(cart.period.returnHour)} WIB.
                  </p>
                ) : (
                  <div className="mt-2">
                    <PeriodPicker
                      id="cart-periode"
                      value={cart.period}
                      onApply={handleApplyPeriod}
                      submitLabel="Simpan & cek stok"
                      compact
                    />
                  </div>
                )}
              </section>

              {/* Items list (FR-CART-03) */}
              <section
                aria-labelledby="items-title"
                className="mt-4 rounded-xl border border-line bg-surface p-5 sm:p-6"
              >
                <h2 id="items-title" className="mb-3 text-xl">
                  Barang ({resolvedLines.reduce((s, l) => s + l.quantity, 0)})
                </h2>

                <ul className="m-0 list-none p-0 divide-y divide-line">
                  {resolvedLines.map((line) => {
                    const isSale = line.product.kind === 'sale';
                    const imgSrc = line.variant.imagePath ?? line.product.imagePath;
                    return (
                      <li
                        key={line.variantId}
                        className="grid grid-cols-[64px_minmax(0,1fr)] sm:grid-cols-[88px_minmax(0,1fr)_auto] items-start gap-4 py-4 first:pt-1 last:pb-1"
                      >
                        <Image
                          src={imgSrc}
                          alt={line.product.name}
                          width={560}
                          height={560}
                          sizes="88px"
                          className="h-16 w-16 sm:h-[88px] sm:w-[88px] rounded-lg object-cover bg-surface-2"
                        />

                        <div className="min-w-0">
                          <h3 className="m-0 text-base font-bold">
                            <Link
                              href={`/shop/${line.product.slug}`}
                              className="text-ink no-underline hover:text-brand hover:underline"
                            >
                              {line.product.name}
                            </Link>
                          </h3>
                          <p className="m-0 mt-0.5 text-sm text-muted">
                            {line.variant.name !== 'Standar' ? `${line.variant.name}. ` : ''}
                            {isSale
                              ? `Barang beli (tidak dikembalikan). ${formatRupiah(line.product.price)} / item.`
                              : `${formatRupiah(line.product.price)} ${line.product.priceNote ? `/ ${line.product.priceNote}` : ''} / malam.`}
                          </p>

                          {line.exceeds && (
                            <p role="alert" className="mt-1.5 mb-0 text-xs font-semibold text-danger">
                              Perlu diperbaiki:{' '}
                              {line.available <= 0
                                ? 'Barang ini habis untuk tanggal yang dipilih. Hapus atau ganti tanggal.'
                                : `Tersisa ${line.available} unit, di keranjang ada ${line.quantity}. Kurangi jumlahnya.`}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap items-center gap-2.5">
                            <QuantityStepper
                              value={line.quantity}
                              min={1}
                              max={Math.max(1, line.available)}
                              disabled={line.available <= 0}
                              itemName={line.product.name}
                              compact
                              onChange={(next) => {
                                updateQuantity(user.id, line.variantId, next);
                              }}
                            />
                            {line.exceeds && line.available > 0 && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => updateQuantity(user.id, line.variantId, line.available)}
                              >
                                Sesuaikan ke {line.available}
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm btn-plain"
                              onClick={() => {
                                removeItem(user.id, line.variantId);
                                notify.toast({
                                  tone: 'ok',
                                  message: `${line.product.name} dihapus dari keranjang.`,
                                });
                              }}
                            >
                              Hapus<span className="sr-only"> {line.product.name}</span>
                            </button>
                          </div>
                        </div>

                        <p className="col-start-2 sm:col-start-auto m-0 sm:text-right">
                          <strong className="num text-base">{formatRupiah(line.lineTotal)}</strong>
                          <br />
                          <span className="text-xs text-muted">
                            {isSale ? `${line.quantity} item (beli)` : `${line.quantity} unit x ${nights} malam`}
                          </span>
                        </p>
                      </li>
                    );
                  })}
                </ul>

                <p className="mt-4 mb-0 text-sm">
                  <Link href="/shop" className="font-semibold text-brand underline underline-offset-3">
                    Tambah barang lain dari katalog
                  </Link>
                </p>
              </section>
            </div>

            {/* Summary sidebar */}
            <aside
              aria-labelledby="sum-title"
              className="rounded-2xl bg-surface-2 p-6 border border-line lg:sticky lg:top-24"
            >
              <h2 id="sum-title" className="mb-4 text-xl">
                Ringkasan
              </h2>
              <dl className="m-0 grid grid-cols-[1fr_auto] gap-y-2.5 text-sm">
                <dt className="pr-3 text-muted">Sewa ({nights} malam)</dt>
                <dd className="m-0 text-right num font-medium">{formatRupiah(totals.rentalSubtotal)}</dd>
                <dt className="pr-3 text-muted">Barang beli</dt>
                <dd className="m-0 text-right num font-medium">{formatRupiah(totals.saleSubtotal)}</dd>
              </dl>
              <div className="mt-4 flex items-baseline justify-between gap-2 rounded-xl border border-brand/25 bg-brand-tint px-4 py-3">
                <span className="text-sm font-bold text-ink">Total sebelum ongkir</span>
                <span className="text-lg font-bold text-brand num">{formatRupiah(totals.total)}</span>
              </div>
              <p className="mt-3 mb-0 text-xs text-muted">
                Harga selalu mengikuti tarif terbaru toko. Ongkir dan pilihan DP 50% diatur di langkah berikutnya.
              </p>

              {canCheckout ? (
                <Link href="/checkout" className="btn btn-primary btn-lg w-full mt-5">
                  Lanjut ke pengambilan dan pembayaran
                </Link>
              ) : (
                <button type="button" disabled className="btn btn-primary btn-lg w-full mt-5">
                  Perbaiki keranjang untuk lanjut
                </button>
              )}
            </aside>
          </AnimatedContent>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
