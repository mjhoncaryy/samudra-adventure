'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { Product } from '@/types/domain';
import { calculateLineTotal, formatRupiah } from '@/lib/rental/pricing';
import { StockIndicator } from '@/components/ui/Notice';
import { QuantityStepper } from '@/components/ui/QuantityStepper';

interface ProductCardProps {
  product: Product;
  availabilityMap: Record<string, number>;
  cartQtyByVariant: Record<string, number>;
  hasValidPeriod: boolean;
  nights: number;
  isGuest: boolean;
  onAdd: (variantId: string, quantity: number, maxAvailable: number, label: string) => void;
  onNeedLogin: () => void;
  onNeedPeriod: () => void;
  detailQuery?: string;
}

export function ProductCard({
  product,
  availabilityMap,
  cartQtyByVariant,
  hasValidPeriod,
  nights,
  isGuest,
  onAdd,
  onNeedLogin,
  onNeedPeriod,
  detailQuery = '',
}: ProductCardProps) {
  const hasMultipleVariants = product.variants.length > 1;
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    hasMultipleVariants ? '' : (product.variants[0]?.id ?? ''),
  );
  const [qty, setQty] = useState<number>(1);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ??
    (!hasMultipleVariants ? product.variants[0] : undefined);

  const totalCategoryAvailable = product.variants.reduce(
    (sum, v) => sum + (availabilityMap[v.id] ?? v.stock),
    0,
  );

  const activeAvailable = selectedVariant
    ? (availabilityMap[selectedVariant.id] ?? selectedVariant.stock)
    : totalCategoryAvailable;

  const inCartQty = selectedVariant ? (cartQtyByVariant[selectedVariant.id] ?? 0) : 0;
  const remainingCanAdd = Math.max(0, activeAvailable - inCartQty);

  const displayImage = selectedVariant?.imagePath ?? product.imagePath;
  const detailHref = `/shop/${product.slug}${detailQuery}`;
  const isSale = product.kind === 'sale';
  const isOut = activeAvailable <= 0;
  const clampedQty = Math.min(qty, Math.max(1, remainingCanAdd));
  const savings =
    product.compareAtPrice !== null && product.compareAtPrice > product.price
      ? product.compareAtPrice - product.price
      : null;

  const variantCountLabel = hasMultipleVariants
    ? `${product.variants.length} ${(product.variantLabel ?? 'varian').toLowerCase()}`
    : null;

  const showSubtotalPreview = hasValidPeriod && !isOut && remainingCanAdd > 0 && (nights > 1 || clampedQty > 1);
  const previewSubtotal = calculateLineTotal(product.kind, product.price, clampedQty, nights);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setVariantError(null);

    if (isGuest) {
      onNeedLogin();
      return;
    }
    if (!hasValidPeriod) {
      onNeedPeriod();
      return;
    }
    if (!selectedVariant) {
      setVariantError(`Pilih ${product.variantLabel?.toLowerCase() ?? 'varian'} terlebih dahulu.`);
      return;
    }
    if (remainingCanAdd <= 0) return;

    const addCount = Math.min(qty, remainingCanAdd);
    const label =
      selectedVariant.name !== 'Standar'
        ? `${product.name} (${selectedVariant.name})`
        : product.name;
    onAdd(selectedVariant.id, addCount, activeAvailable, label);
    setQty(1);
    setJustAdded(`✓ Ditambahkan (${addCount})`);
    window.setTimeout(() => setJustAdded(null), 2200);
  }

  return (
    <article
      className={`card-interactive group grid grid-cols-[106px_minmax(0,1fr)] items-start rounded-2xl border border-line bg-surface overflow-hidden sm:flex sm:flex-col ${
        isOut ? 'opacity-80' : ''
      }`}
    >
      {/* Image stage */}
      <Link
        href={detailHref}
        className="relative block m-3 mr-0 rounded-xl overflow-hidden bg-surface-2 sm:m-0 sm:w-full sm:rounded-none"
      >
        <Image
          src={displayImage}
          alt={product.name}
          width={560}
          height={560}
          sizes="(max-width: 640px) 96px, (max-width: 1280px) 42vw, 25vw"
          className={`h-[96px] w-[96px] sm:h-auto sm:w-full aspect-square sm:aspect-[4/3] object-cover motion-safe:transition-transform motion-safe:duration-500 ${
            isOut ? 'grayscale-[40%]' : 'group-hover:scale-[1.06]'
          }`}
        />

        {/* Desktop top-left functional labels (promo savings or sale item) */}
        <div className="hidden sm:flex flex-wrap gap-1.5 absolute left-3 top-3 pointer-events-none">
          {savings !== null && (
            <span className="rounded-lg bg-brand px-2.5 py-1 text-[0.72rem] font-bold text-on-brand num shadow-xs">
              Hemat {formatRupiah(savings)}
            </span>
          )}
          {isSale && (
            <span className="rounded-lg bg-warn-bg border border-warn-ink/20 px-2.5 py-1 text-[0.72rem] font-bold text-warn-ink shadow-xs">
              Beli baru
            </span>
          )}
        </div>

        {/* Desktop bottom-left solid-background stock chip for high readability over photos (R-25) */}
        <div className="hidden sm:flex items-center justify-between gap-2 absolute inset-x-3 bottom-3 pointer-events-none">
          <span className="rounded-lg border border-line bg-surface px-2.5 py-1 shadow-xs">
            <StockIndicator available={activeAvailable} hasDates={hasValidPeriod} isSale={isSale} />
          </span>
          {variantCountLabel && (
            <span className="rounded-lg border border-line bg-surface px-2 py-1 text-[0.72rem] font-semibold text-ink shadow-xs num">
              {variantCountLabel}
            </span>
          )}
        </div>
      </Link>

      {/* Card body */}
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4 sm:pt-3.5 min-w-0 w-full">
        {/* Mobile inline status tags */}
        <div className="flex flex-wrap items-center gap-1.5 sm:hidden">
          {isSale && (
            <span className="rounded-md bg-warn-bg px-2 py-0.5 text-[0.7rem] font-bold text-warn-ink">
              Beli (tidak dikembalikan)
            </span>
          )}
          {savings !== null && (
            <span className="rounded-md bg-brand px-2 py-0.5 text-[0.7rem] font-bold text-on-brand num">
              Hemat {formatRupiah(savings)}
            </span>
          )}
          {variantCountLabel && (
            <span className="rounded-md bg-surface-2 border border-line px-1.5 py-0.5 text-[0.7rem] font-semibold text-muted num">
              {variantCountLabel}
            </span>
          )}
        </div>

        <div className="flex items-start justify-between gap-2">
          <h3 className="m-0 font-head text-[1.06rem] sm:text-[1.1rem] font-bold leading-snug">
            <Link
              href={detailHref}
              className="block py-0.5 -my-0.5 text-ink no-underline group-hover:text-brand hover:underline underline-offset-3"
            >
              {product.name}
            </Link>
          </h3>
          {inCartQty > 0 && (
            <span
              className="shrink-0 rounded-full bg-brand-tint border border-brand/25 px-2 py-0.5 text-[0.7rem] font-bold text-brand num"
              title={`${inCartQty} unit di keranjang`}
            >
              {inCartQty} di tas
            </span>
          )}
        </div>

        <p className="m-0 text-[0.83rem] text-muted leading-snug line-clamp-2">
          {product.shortSpec}
        </p>

        {/* Price block */}
        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-t border-line pt-2.5">
          <p className="m-0 font-head text-[1.15rem] font-bold num text-ink">
            {product.compareAtPrice !== null && (
              <>
                <s className="mr-1.5 font-body text-[0.8rem] font-normal text-muted">
                  {formatRupiah(product.compareAtPrice)}
                </s>{' '}
              </>
            )}
            <span className={savings !== null ? 'text-brand' : ''}>
              {formatRupiah(product.price)}
            </span>{' '}
            <span className="font-body text-[0.78rem] font-normal text-muted">
              {isSale ? '/ beli' : product.priceNote ? `/ ${product.priceNote} / malam` : '/ malam'}
            </span>
          </p>
          <span className="sm:hidden">
            <StockIndicator available={activeAvailable} hasDates={hasValidPeriod} isSale={isSale} />
          </span>
        </div>

        {showSubtotalPreview && (
          <p className="m-0 text-[0.75rem] text-muted num">
            {isSale
              ? `Subtotal ${clampedQty} item: `
              : `Estimasi ${clampedQty} x ${nights} malam: `}
            <strong className="text-ink">{formatRupiah(previewSubtotal)}</strong>
          </p>
        )}

        {/* Controls */}
        <form onSubmit={handleSubmit} className="mt-auto grid gap-2.5 pt-2.5">
          {hasMultipleVariants && (
            <div className="grid gap-1">
              <label
                htmlFor={`var-${product.slug}`}
                className="text-xs font-semibold text-ink"
              >
                {product.variantLabel ?? 'Varian'}
              </label>
              <select
                id={`var-${product.slug}`}
                value={selectedVariantId}
                onChange={(e) => {
                  setSelectedVariantId(e.target.value);
                  setVariantError(null);
                  setQty(1);
                }}
                aria-invalid={variantError ? 'true' : undefined}
                className="input-control text-sm !min-h-[44px] !py-1.5"
              >
                <option value="">
                  Pilih {product.variantLabel?.toLowerCase() ?? 'varian'}...
                </option>
                {product.variants.map((v) => {
                  const avail = availabilityMap[v.id] ?? v.stock;
                  return (
                    <option key={v.id} value={v.id} disabled={avail <= 0}>
                      {v.name} ({avail > 0 ? `${hasValidPeriod ? 'tersedia' : 'stok'} ${avail}` : 'habis'})
                    </option>
                  );
                })}
              </select>
              {variantError && (
                <span role="alert" className="text-xs font-semibold text-danger">
                  {variantError}
                </span>
              )}
            </div>
          )}

          {isOut ? (
            <button type="button" disabled className="btn btn-sm w-full">
              Tidak tersedia
            </button>
          ) : remainingCanAdd <= 0 && selectedVariant ? (
            <Link href="/cart" className="btn btn-sm w-full">
              Batas stok di keranjang
            </Link>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <QuantityStepper
                value={clampedQty}
                min={1}
                max={Math.max(1, remainingCanAdd)}
                itemName={product.name}
                onChange={setQty}
                compact
              />
              <button
                type="submit"
                className={`btn btn-sm flex-1 min-w-[84px] ${
                  justAdded
                    ? 'btn-ok'
                    : 'hover:!bg-brand hover:!text-on-brand hover:!border-brand'
                }`}
              >
                {justAdded ?? (
                  <>
                    Tambah
                    <span className="sr-only"> {product.name} ke keranjang</span>
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      </div>
    </article>
  );
}
