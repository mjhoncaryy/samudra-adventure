'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import type { Category, Order, Product, ProductVariant } from '@/types/domain';
import { CATEGORIES as STATIC_CATEGORIES } from '@/lib/data/catalog';
import {
  findAffectedFutureBookings,
  getUnitsOutToday,
  type AffectedBookingNight,
} from '@/lib/rental/availability';
import { formatShortDate } from '@/lib/rental/nights';
import { formatRupiah } from '@/lib/rental/pricing';
import { adminPriceSchema, adminStockSchema } from '@/lib/validation/schemas';
import { EmptyOrErrorState, LoadingNotice, Notice } from '@/components/ui/Notice';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { fetchCatalog, fetchOrders } from '@/lib/supabase/queries';
import { notify } from '@/stores/notify';

type SaveResult = { ok: boolean; error?: string };

function VariantStockRow({
  product,
  variant,
  orders,
  onSaveStock,
}: {
  product: Product;
  variant: ProductVariant;
  orders: Order[];
  onSaveStock: (variantId: string, stock: number) => Promise<SaveResult>;
}) {
  const [stockStr, setStockStr] = useState(String(variant.stock));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [warningNights, setWarningNights] = useState<AffectedBookingNight[] | null>(null);

  useEffect(() => {
    setStockStr(String(variant.stock));
  }, [variant.stock]);

  const outToday = useMemo(() => getUnitsOutToday(variant.id, orders), [variant.id, orders]);

  async function commitSave(parsedStock: number) {
    setSaving(true);
    setError(null);
    const res = await onSaveStock(variant.id, parsedStock);
    setSaving(false);
    if (!res.ok) {
      const msg = res.error ?? 'Gagal menyimpan stok.';
      setError(msg);
      notify.toast({ tone: 'err', title: 'Gagal menyimpan stok', message: msg });
      return;
    }
    setWarningNights(null);
    setError(null);
    setSaved(true);
    notify.toast({
      tone: 'ok',
      message: `Stok ${product.name} (${variant.name}) diperbarui menjadi ${parsedStock}.`,
    });
    window.setTimeout(() => setSaved(false), 2000);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaved(false);
    setWarningNights(null);

    if (stockStr.trim() === '' || !/^-?\d+$/.test(stockStr.trim())) {
      setError('Stok harus angka bulat 0 sampai 999.');
      return;
    }
    const parsedNum = Number(stockStr.trim());
    const parsed = adminStockSchema.safeParse({ stock: parsedNum });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Stok tidak valid.');
      return;
    }

    // FR-ADM-08: warn admin when reducing rental stock below already-booked units on a future night.
    if (product.kind === 'rental' && parsed.data.stock < variant.stock) {
      const affected = findAffectedFutureBookings(variant.id, parsed.data.stock, orders);
      if (affected.length > 0) {
        setWarningNights(affected);
        return;
      }
    }

    void commitSave(parsed.data.stock);
  }

  return (
    <div className="border-t border-line px-4 py-2.5 lg:pl-[82px]">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_120px_145px_auto] sm:items-end"
      >
        <div className="sm:self-center">
          <strong className="text-sm font-semibold text-ink">{variant.name}</strong>
        </div>

        <label className="grid gap-1 text-xs font-semibold text-muted">
          <span>Stok</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={999}
            step={1}
            value={stockStr}
            onChange={(e) => {
              setStockStr(e.target.value);
              setError(null);
              setWarningNights(null);
              setSaved(false);
            }}
            aria-invalid={error ? 'true' : undefined}
            className="input-control !min-h-[44px] text-sm num"
          />
        </label>

        <span className="text-xs text-muted sm:self-center num">
          {product.kind === 'sale' ? 'Barang beli' : `Keluar hari ini: ${outToday}`}
        </span>

        <button type="submit" disabled={saving} className={`btn btn-sm ${saved ? 'btn-ok' : ''}`}>
          {saving ? 'Menyimpan...' : saved ? '✓ Tersimpan' : 'Simpan'}
          <span className="sr-only">
            {' '}
            stok {product.name} {variant.name}
          </span>
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-1.5 mb-0 text-xs font-semibold text-danger">
          Perlu diperbaiki: {error}
        </p>
      )}

      {warningNights && warningNights.length > 0 && (
        <Notice tone="warn" className="mt-2.5">
          <p className="m-0 text-xs">
            <strong>Peringatan stok lebih kecil dari pesanan aktif:</strong>{' '}
            {warningNights
              .map(
                (n) =>
                  `${formatShortDate(n.date)} (${n.booked} unit dipesan: ${n.orderNumbers.join(', ')})`,
              )
              .join('; ')}
            .
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void commitSave(Number(stockStr.trim()))}
              className="btn btn-sm"
            >
              {saving ? 'Menyimpan...' : `Tetap simpan (${stockStr.trim()})`}
            </button>
            <button
              type="button"
              onClick={() => {
                setStockStr(String(variant.stock));
                setWarningNights(null);
              }}
              className="btn btn-sm btn-plain"
            >
              Batal
            </button>
          </div>
        </Notice>
      )}
    </div>
  );
}

function ProductEditorCard({
  product,
  orders,
  onSavePrice,
  onSaveStock,
}: {
  product: Product;
  orders: Order[];
  onSavePrice: (
    productId: string,
    price: number,
    compareAtPrice: number | null,
  ) => Promise<SaveResult>;
  onSaveStock: (variantId: string, stock: number) => Promise<SaveResult>;
}) {
  const [priceStr, setPriceStr] = useState(String(product.price));
  const [compareStr, setCompareStr] = useState(
    product.compareAtPrice !== null ? String(product.compareAtPrice) : '',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setPriceStr(String(product.price));
    setCompareStr(product.compareAtPrice !== null ? String(product.compareAtPrice) : '');
  }, [product.price, product.compareAtPrice]);

  async function handlePriceSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaved(false);

    if (priceStr.trim() === '' || !/^-?\d+$/.test(priceStr.trim())) {
      setError('Harga harus angka bulat rupiah lebih dari 0.');
      return;
    }
    const priceNum = Number(priceStr.trim());

    let compareNum: number | null = null;
    if (compareStr.trim() !== '') {
      if (!/^-?\d+$/.test(compareStr.trim())) {
        setError('Harga coret harus angka bulat rupiah, atau kosongkan.');
        return;
      }
      compareNum = Number(compareStr.trim());
    }

    const parsed = adminPriceSchema.safeParse({ price: priceNum, compareAtPrice: compareNum });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Harga tidak valid.');
      return;
    }

    setSaving(true);
    const res = await onSavePrice(product.id, parsed.data.price, parsed.data.compareAtPrice);
    setSaving(false);
    if (!res.ok) {
      const msg = res.error ?? 'Gagal menyimpan harga.';
      setError(msg);
      notify.toast({ tone: 'err', title: 'Gagal menyimpan harga', message: msg });
      return;
    }

    setSaved(true);
    notify.toast({
      tone: 'ok',
      message: `Harga ${product.name} diperbarui menjadi ${formatRupiah(parsed.data.price)}.`,
    });
    window.setTimeout(() => setSaved(false), 2000);
  }

  return (
    <article
      aria-labelledby={`p-${product.slug}`}
      className="mt-3 overflow-hidden rounded-xl border border-line bg-surface"
    >
      <div className="p-3.5 sm:p-4">
        <form
          onSubmit={handlePriceSubmit}
          noValidate
          className="grid grid-cols-[52px_minmax(0,1fr)] gap-3 lg:grid-cols-[52px_minmax(0,1fr)_150px_150px_auto] lg:items-end"
        >
          <Image
            src={product.imagePath}
            alt=""
            width={560}
            height={560}
            sizes="52px"
            className="h-[52px] w-[52px] self-center rounded-lg object-cover bg-surface-2"
          />

          <div className="self-center min-w-0">
            <h3 id={`p-${product.slug}`} className="m-0 text-base font-bold">
              {product.name}
            </h3>
            <span className="text-xs text-muted">
              {product.kind === 'sale'
                ? 'Beli (harga sekali bayar)'
                : `Sewa (per malam${product.priceNote ? `, ${product.priceNote}` : ''})`}
              {product.compareAtPrice !== null && (
                <>
                  {' · '}coret <s className="num">{formatRupiah(product.compareAtPrice)}</s>
                </>
              )}
            </span>
          </div>

          <label className="col-span-2 sm:col-span-1 lg:col-span-1 grid gap-1 text-xs font-semibold text-muted">
            <span>Harga (Rp)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={priceStr}
              onChange={(e) => {
                setPriceStr(e.target.value);
                setError(null);
                setSaved(false);
              }}
              aria-invalid={error ? 'true' : undefined}
              className="input-control !min-h-[44px] text-sm num"
            />
          </label>

          <label className="col-span-2 sm:col-span-1 lg:col-span-1 grid gap-1 text-xs font-semibold text-muted">
            <span>Harga coret (opsional)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="Kosongkan"
              value={compareStr}
              onChange={(e) => {
                setCompareStr(e.target.value);
                setError(null);
                setSaved(false);
              }}
              aria-invalid={error ? 'true' : undefined}
              className="input-control !min-h-[44px] text-sm num"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className={`btn btn-sm col-span-2 lg:col-span-1 ${saved ? 'btn-ok' : ''}`}
          >
            {saving ? 'Menyimpan...' : saved ? '✓ Tersimpan' : 'Simpan'}
            <span className="sr-only"> harga {product.name}</span>
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-2 mb-0 text-xs font-semibold text-danger">
            Perlu diperbaiki: {error}
          </p>
        )}
      </div>

      <div className="bg-surface-2">
        {product.variants.map((variant) => (
          <VariantStockRow
            key={variant.id}
            product={product}
            variant={variant}
            orders={orders}
            onSaveStock={onSaveStock}
          />
        ))}
      </div>
    </article>
  );
}

export default function AdminProductsPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [categories, setCategories] = useState<Category[]>(STATIC_CATEGORIES);
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    document.title = 'Barang, stok, dan harga | Admin Samudra Adventure';
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catRes, orderList] = await Promise.all([
        fetchCatalog(supabase),
        fetchOrders(supabase),
      ]);
      setCategories(catRes.categories.length > 0 ? catRes.categories : STATIC_CATEGORIES);
      setCatalog(catRes.products);
      setOrders(orderList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data barang dan pesanan.');
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateProductPrice = useCallback(
    async (
      productId: string,
      price: number,
      compareAtPrice: number | null,
    ): Promise<SaveResult> => {
      const { data, error: updateError } = await supabase
        .from('products')
        .update({ price, compare_at_price: compareAtPrice })
        .eq('id', productId)
        .select('id, price, compare_at_price')
        .single();

      if (updateError || !data) {
        return {
          ok: false,
          error: updateError?.message
            ? `Gagal menyimpan harga: ${updateError.message}`
            : 'Gagal menyimpan harga. Pastikan Anda masuk sebagai admin.',
        };
      }

      setCatalog((prev) =>
        prev.map((p) =>
          p.id === data.id
            ? { ...p, price: data.price, compareAtPrice: data.compare_at_price }
            : p,
        ),
      );
      return { ok: true };
    },
    [supabase],
  );

  const updateVariantStock = useCallback(
    async (variantId: string, stock: number): Promise<SaveResult> => {
      const { data, error: updateError } = await supabase
        .from('product_variants')
        .update({ stock })
        .eq('id', variantId)
        .select('id, stock')
        .single();

      if (updateError || !data) {
        return {
          ok: false,
          error: updateError?.message
            ? `Gagal menyimpan stok: ${updateError.message}`
            : 'Gagal menyimpan stok. Pastikan Anda masuk sebagai admin.',
        };
      }

      setCatalog((prev) =>
        prev.map((p) => ({
          ...p,
          variants: p.variants.map((v) => (v.id === data.id ? { ...v, stock: data.stock } : v)),
        })),
      );
      return { ok: true };
    },
    [supabase],
  );

  const totalVariants = useMemo(
    () => catalog.reduce((sum, p) => sum + p.variants.length, 0),
    [catalog],
  );

  const normalizedQuery = query.trim().toLowerCase();
  const grouped = useMemo(() => {
    return categories
      .map((category) => ({
        category,
        items: catalog.filter((p) => {
          if (p.categorySlug !== category.slug) return false;
          if (!normalizedQuery) return true;
          return (
            p.name.toLowerCase().includes(normalizedQuery) ||
            p.variants.some((v) => v.name.toLowerCase().includes(normalizedQuery))
          );
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [categories, catalog, normalizedQuery]);

  return (
    <div className="wrap">
      <h1 className="mb-1 text-[clamp(1.8rem,1.3rem+1.8vw,2.6rem)]">Barang, stok, dan harga</h1>
      <p className="m-0 text-sm text-muted">
        {catalog.length} produk, {totalVariants} varian. Harga coret bersifat opsional; jika diisi harus lebih besar dari harga. Perubahan harga hanya berlaku untuk pesanan baru.
      </p>

      <Notice tone="warn" className="mt-4">
        <p className="m-0">
          Stok awal semua varian diisi angka contoh (5 unit). Ganti dengan jumlah stok asli sebelum toko dibuka. Penambahan atau penghapusan produk dilakukan di luar MVP.
        </p>
      </Notice>

      <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Lompat ke kategori" className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <a key={cat.slug} href={`#adm-${cat.slug}`} className="btn btn-sm btn-plain">
              {cat.name}
            </a>
          ))}
        </nav>

        <div className="md:w-[260px]">
          <label htmlFor="adm-search" className="sr-only">
            Cari produk atau varian
          </label>
          <input
            id="adm-search"
            type="search"
            placeholder="Cari produk atau varian..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input-control !min-h-[44px] text-sm"
          />
        </div>
      </div>

      {loading && catalog.length === 0 ? (
        <div className="mt-6">
          <LoadingNotice message="Memuat daftar barang, stok, dan harga..." />
        </div>
      ) : error ? (
        <div className="mt-6">
          <EmptyOrErrorState
            title="Data barang gagal dimuat"
            description={error}
            action={
              <button type="button" onClick={() => void loadData()} className="btn">
                Coba muat ulang
              </button>
            }
          />
        </div>
      ) : grouped.length === 0 ? (
        <div className="mt-6">
          <EmptyOrErrorState
            title="Tidak ada barang yang cocok"
            description="Coba kata kunci lain atau hapus pencarian."
            action={
              <button type="button" onClick={() => setQuery('')} className="btn">
                Hapus pencarian
              </button>
            }
          />
        </div>
      ) : (
        grouped.map(({ category, items }) => (
          <section
            key={category.slug}
            id={`adm-${category.slug}`}
            aria-labelledby={`g-${category.slug}`}
            className="mt-8 scroll-mt-24"
          >
            <h2 id={`g-${category.slug}`} className="mb-1 text-2xl">
              {category.name}{' '}
              <span className="font-body text-sm text-muted">({items.length} barang)</span>
            </h2>
            {items.map((product) => (
              <ProductEditorCard
                key={product.id}
                product={product}
                orders={orders}
                onSavePrice={updateProductPrice}
                onSaveStock={updateVariantStock}
              />
            ))}
          </section>
        ))
      )}
    </div>
  );
}
