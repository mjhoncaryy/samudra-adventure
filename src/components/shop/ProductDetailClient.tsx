'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { Product, RentalPeriod } from '@/types/domain';
import { getCategoryBySlug } from '@/lib/data/catalog';
import { formatHourSlot } from '@/lib/rental/config';
import {
  formatJakartaDate,
  parseJakartaIsoToParts,
  toJakartaIso,
  validateRentalPeriod,
} from '@/lib/rental/nights';
import { calculateLineTotal, formatRupiah } from '@/lib/rental/pricing';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { buildStockFallbackMap, fetchAvailabilityMap } from '@/lib/supabase/queries';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCartStore, useUserCart } from '@/stores/cart';
import { Notice, StockIndicator } from '@/components/ui/Notice';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { PeriodPicker } from './PeriodPicker';
import AnimatedContent from '@/components/reactbits/AnimatedContent';

export function ProductDetailClient({ initialProduct }: { initialProduct: Product }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user } = useAuth();
  const product = initialProduct;

  const userCart = useUserCart(user?.id ?? null);
  const setUserPeriod = useCartStore((s) => s.setPeriod);
  const setGuestPeriod = useCartStore((s) => s.setGuestPeriod);
  const addItem = useCartStore((s) => s.addItem);

  const urlPeriod = useMemo<RentalPeriod | null>(() => {
    const f = searchParams.get('from');
    const t = searchParams.get('to');
    if (!f || !t) return null;
    const s = parseJakartaIsoToParts(f);
    const e = parseJakartaIsoToParts(t);
    if (!s || !e) return null;
    const v = validateRentalPeriod(s.date, s.hour, e.date, e.hour);
    return v.valid ? { pickupDate: s.date, pickupHour: s.hour, returnDate: e.date, returnHour: e.hour } : null;
  }, [searchParams]);

  const activePeriod = userCart.period ?? urlPeriod;
  const periodCheck = activePeriod
    ? validateRentalPeriod(
        activePeriod.pickupDate,
        activePeriod.pickupHour,
        activePeriod.returnDate,
        activePeriod.returnHour,
      )
    : null;
  const hasValidPeriod = Boolean(periodCheck?.valid);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    product?.variants[0]?.id ?? '',
  );
  const [qty, setQty] = useState(1);
  const [showPeriodEditor, setShowPeriodEditor] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const [availabilityMap, setAvailabilityMap] = useState<Record<string, number>>(() =>
    buildStockFallbackMap([product]),
  );

  const fromIso =
    hasValidPeriod && activePeriod
      ? toJakartaIso(activePeriod.pickupDate, activePeriod.pickupHour)
      : null;
  const toIso =
    hasValidPeriod && activePeriod
      ? toJakartaIso(activePeriod.returnDate, activePeriod.returnHour)
      : null;

  useEffect(() => {
    if (!fromIso || !toIso) {
      setAvailabilityMap(buildStockFallbackMap([product]));
      return;
    }
    let cancelled = false;
    void fetchAvailabilityMap(supabase, fromIso, toIso)
      .then((map) => {
        if (!cancelled) setAvailabilityMap(map);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFeedback({
            tone: 'warn',
            text: err instanceof Error ? err.message : 'Gagal mengecek ketersediaan stok.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, product, fromIso, toIso]);

  if (!product) {
    return (
      <main id="main" className="wrap flex-1 py-16">
        <h1 className="text-3xl mb-2">Barang tidak ditemukan</h1>
        <p className="text-muted mb-5">Produk ini tidak tersedia di katalog kami.</p>
        <Link href="/shop" className="btn btn-primary">
          Kembali ke katalog
        </Link>
      </main>
    );
  }

  const category = getCategoryBySlug(product.categorySlug);
  const isSale = product.kind === 'sale';
  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const available = selectedVariant ? (availabilityMap[selectedVariant.id] ?? selectedVariant.stock) : 0;
  const inCartQty = selectedVariant
    ? (userCart.lines.find((l) => l.variantId === selectedVariant.id)?.quantity ?? 0)
    : 0;
  const remainingCanAdd = Math.max(0, available - inCartQty);

  const variantImages = product.variants.filter((v) => Boolean(v.imagePath));
  const nights = periodCheck?.valid && periodCheck.nights ? periodCheck.nights : 1;
  const previewTotal = calculateLineTotal(product.kind, product.price, Math.min(qty, Math.max(1, remainingCanAdd)), nights);

  function handleApplyPeriod(period: RentalPeriod) {
    if (user) {
      setUserPeriod(user.id, period);
    } else {
      setGuestPeriod(period);
    }
    setShowPeriodEditor(false);
    setFeedback(null);
    const params = new URLSearchParams();
    params.set('from', toJakartaIso(period.pickupDate, period.pickupHour));
    params.set('to', toJakartaIso(period.returnDate, period.returnHour));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      const qs = searchParams.toString();
      router.push(`/login?next=${encodeURIComponent(qs ? `${pathname}?${qs}` : pathname)}`);
      return;
    }
    if (user.role === 'admin') {
      setFeedback({
        tone: 'warn',
        text: 'Akun admin tidak dapat membuat pesanan. Masuk sebagai pelanggan untuk menyewa.',
      });
      return;
    }
    if (!hasValidPeriod) {
      setShowPeriodEditor(true);
      setFeedback({
        tone: 'warn',
        text: 'Pilih tanggal ambil dan kembali terlebih dahulu sebelum menambahkan ke keranjang.',
      });
      return;
    }
    if (!product || !selectedVariant || remainingCanAdd <= 0) return;

    const addCount = Math.min(qty, remainingCanAdd);
    const res = addItem(user.id, selectedVariant.id, addCount, available);
    setQty(1);
    setFeedback({
      tone: 'ok',
      text: `${product.name}${selectedVariant.name !== 'Standar' ? ` (${selectedVariant.name})` : ''} x${res.added} masuk ke keranjang.`,
    });
  }

  return (
    <main id="main" className="flex-1 pb-16">
      <nav className="wrap pt-5 text-sm" aria-label="Lokasi halaman">
        <ol className="m-0 flex flex-wrap list-none gap-1.5 p-0 text-muted">
          <li>
            <Link href="/shop" className="text-brand underline underline-offset-3">
              Katalog
            </Link>
          </li>
          {category && (
            <li className="before:content-['/'] before:mr-1.5 before:text-muted">
              <Link
                href={`/shop?category=${category.slug}`}
                className="text-brand underline underline-offset-3"
              >
                {category.name}
              </Link>
            </li>
          )}
          <li aria-current="page" className="text-ink before:content-['/'] before:mr-1.5 before:text-muted">
            {product.name}
          </li>
        </ol>
      </nav>

      <AnimatedContent trigger="mount" distance={16} duration={0.45} className="wrap grid items-start gap-8 pt-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        {/* Product images: interactive clickable multi-variant gallery */}
        {variantImages.length > 1 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {variantImages.map((v, idx) => {
              const isSelected = selectedVariant?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setSelectedVariantId(v.id);
                    setQty(1);
                  }}
                  aria-pressed={isSelected}
                  className={`group text-left rounded-2xl overflow-hidden border bg-surface p-0 ${
                    isSelected
                      ? 'border-brand ring-2 ring-brand/30'
                      : 'border-line hover:border-brand/60'
                  }`}
                >
                  <div className="overflow-hidden bg-surface-2">
                    <Image
                      src={v.imagePath!}
                      alt={`${product.name} model ${v.name}`}
                      width={560}
                      height={560}
                      priority={idx === 0}
                      sizes="(max-width: 640px) 100vw, 26vw"
                      className="w-full aspect-square object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-[1.04]"
                    />
                  </div>
                  <span className="flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-ink">
                    <span>{v.name}</span>
                    {isSelected && <span className="text-xs text-brand">Dipilih</span>}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <figure className="group m-0 overflow-hidden rounded-2xl border border-line bg-surface-2 max-w-[540px]">
            <Image
              src={product.imagePath}
              alt={product.name}
              width={560}
              height={560}
              priority
              sizes="(max-width: 1024px) 100vw, 48vw"
              className="w-full aspect-square object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-[1.04]"
            />
          </figure>
        )}

        <div className="grid gap-5">
          <div>
            {isSale && (
              <span className="mb-2 inline-block rounded bg-warn-bg px-2.5 py-0.5 text-xs font-bold text-warn-ink">
                Barang beli (tidak disewakan)
              </span>
            )}
            <h1 className="mb-2 text-[clamp(1.9rem,1.4rem+1.8vw,2.75rem)]">{product.name}</h1>
            <p className="mb-3 text-[1.4rem] font-bold num">
              {product.compareAtPrice !== null && (
                <>
                  <s className="mr-2 text-base font-normal text-muted">
                    {formatRupiah(product.compareAtPrice)}
                  </s>{' '}
                </>
              )}
              {formatRupiah(product.price)}{' '}
              <span className="text-sm font-normal text-muted">
                {isSale ? '/ beli' : product.priceNote ? `/ ${product.priceNote} / malam` : '/ malam'}
              </span>
            </p>
            <p className="m-0 text-base text-ink">{product.description}</p>
          </div>

          {product.notes && (
            <Notice tone="warn">
              <p className="m-0">
                <strong>Catatan:</strong> {product.notes}
              </p>
            </Notice>
          )}

          {feedback && (
            <Notice tone={feedback.tone}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0">{feedback.text}</p>
                {feedback.tone === 'ok' && (
                  <Link href="/cart" className="font-semibold text-brand underline underline-offset-3">
                    Buka keranjang
                  </Link>
                )}
              </div>
            </Notice>
          )}

          {showPeriodEditor && (
            <PeriodPicker
              id="detail-periode"
              value={activePeriod}
              onApply={handleApplyPeriod}
              submitLabel="Pakai tanggal ini"
              compact
            />
          )}

          <form onSubmit={handleSubmit} className="grid gap-5">
            {product.variants.length > 1 ? (
              <fieldset className="m-0 border-0 p-0">
                <legend className="mb-2 text-sm font-bold">
                  Pilih {product.variantLabel?.toLowerCase() ?? 'varian'}
                </legend>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {product.variants.map((v) => {
                    const vAvail = availabilityMap[v.id] ?? v.stock;
                    const checked = selectedVariant?.id === v.id;
                    return (
                      <label
                        key={v.id}
                        className={`grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-xl border-[1.5px] px-4 py-3 ${
                          checked
                            ? 'border-brand bg-brand-tint'
                            : 'border-line bg-surface hover:border-line-strong'
                        } ${vAvail <= 0 ? 'opacity-60' : ''}`}
                      >
                        <input
                          type="radio"
                          name="variant"
                          value={v.id}
                          checked={checked}
                          onChange={() => {
                            setSelectedVariantId(v.id);
                            setQty(1);
                          }}
                          className="mt-0.5 h-5 w-5 accent-brand"
                        />
                        <span className="min-w-0">
                          <strong className="block text-sm font-bold">
                            {v.name}
                            {checked && (
                              <span className="ml-1 font-normal text-brand">(dipilih)</span>
                            )}
                          </strong>
                          {v.spec && <span className="block text-xs text-muted mt-0.5">{v.spec}</span>}
                          <span className="mt-1 block">
                            <StockIndicator available={vAvail} hasDates={hasValidPeriod} isSale={isSale} />
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {selectedVariant && selectedVariant.name !== 'Standar' && (
                  <span className="text-muted">
                    Model: <strong className="text-ink">{selectedVariant.name}</strong>
                  </span>
                )}
                <StockIndicator available={available} hasDates={hasValidPeriod} isSale={isSale} />
              </div>
            )}

            <div className="grid gap-1.5">
              <label htmlFor="detail-qty" className="text-sm font-semibold">
                Jumlah {product.priceNote === 'per pasang' ? '(pasang)' : ''}
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <QuantityStepper
                  id="detail-qty"
                  value={Math.min(qty, Math.max(1, remainingCanAdd))}
                  min={1}
                  max={Math.max(1, remainingCanAdd)}
                  disabled={remainingCanAdd <= 0}
                  itemName={product.name}
                  onChange={setQty}
                />
                {inCartQty > 0 && (
                  <span className="text-sm text-brand font-semibold">
                    Sudah ada {inCartQty} di keranjang
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-surface-2 px-4 py-3.5 border border-line">
              {hasValidPeriod && activePeriod && periodCheck?.nights ? (
                <>
                  <p className="m-0 text-sm">
                    <strong className="text-base num">{formatRupiah(previewTotal)}</strong>{' '}
                    {isSale
                      ? `untuk ${Math.min(qty, Math.max(1, remainingCanAdd))} item (harga beli)`
                      : `untuk ${Math.min(qty, Math.max(1, remainingCanAdd))} unit x ${periodCheck.nights} malam`}
                  </p>
                  <p className="mt-1 mb-0 text-xs text-muted">
                    {formatJakartaDate(activePeriod.pickupDate)} pukul {formatHourSlot(activePeriod.pickupHour)} sampai{' '}
                    {formatJakartaDate(activePeriod.returnDate)} pukul {formatHourSlot(activePeriod.returnHour)} WIB.{' '}
                    <button
                      type="button"
                      onClick={() => setShowPeriodEditor((s) => !s)}
                      className="font-semibold text-brand underline underline-offset-2"
                    >
                      Ubah tanggal
                    </button>
                  </p>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-muted">Belum memilih tanggal sewa.</span>
                  <button
                    type="button"
                    onClick={() => setShowPeriodEditor(true)}
                    className="btn btn-sm"
                  >
                    Pilih tanggal
                  </button>
                </div>
              )}
            </div>

            {available <= 0 ? (
              <button type="button" disabled className="btn w-full">
                {isSale || !hasValidPeriod ? 'Stok habis' : 'Habis untuk tanggal ini'}
              </button>
            ) : remainingCanAdd <= 0 ? (
              <Link href="/cart" className="btn w-full">
                Semua stok tersedia sudah di keranjang (buka keranjang)
              </Link>
            ) : (
              <button type="submit" className="btn btn-primary w-full">
                Tambah ke keranjang
              </button>
            )}
          </form>

          {product.includes.length > 0 && (
            <div className="border-t border-line pt-5">
              <h2 className="mb-3 text-lg">Sudah termasuk</h2>
              <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 text-sm">
                {product.includes.map((inc) => (
                  <li
                    key={inc}
                    className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
                  >
                    <span aria-hidden="true" className="font-bold text-ok">✓</span>
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="m-0 text-xs text-muted">
            Dilarang merokok di dalam tenda. Kerusakan atau kehilangan barang sewaan ditanggung penyewa.{' '}
            <Link href="/#aturan" className="text-brand underline underline-offset-2">
              Aturan sewa lengkap
            </Link>
          </p>
        </div>
      </AnimatedContent>
    </main>
  );
}
