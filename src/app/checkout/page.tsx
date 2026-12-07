'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { Basecamp, FulfillmentType, PaymentPlan, Product } from '@/types/domain';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { EmptyOrErrorState, LoadingNotice, Notice } from '@/components/ui/Notice';
import { StepProgress } from '@/components/ui/StepProgress';
import { BASECAMP_PASIR_KOJA, RENTAL_RULES, STORE_CONFIG } from '@/lib/config/store';
import { findVariantWithProduct } from '@/lib/data/catalog';
import { RENTAL_CONFIG, formatHourSlot } from '@/lib/rental/config';
import { getDeliveryQuote } from '@/lib/rental/delivery';
import { formatJakartaDate, validateRentalPeriod } from '@/lib/rental/nights';
import { calculateOrderTotals, calculatePaymentPlan, formatRupiah } from '@/lib/rental/pricing';
import { checkoutSchema } from '@/lib/validation/schemas';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  createOrderViaRpc,
  fetchBasecamp,
  fetchCatalog,
  type StockShortage,
} from '@/lib/supabase/queries';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCartStore, useUserCart } from '@/stores/cart';

const DeliveryMap = dynamic(
  () => import('@/components/checkout/DeliveryMap').then((mod) => mod.DeliveryMap),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[260px] place-items-center rounded-xl border border-dashed border-line-strong bg-surface-2 p-4 text-sm text-muted">
        Memuat peta OpenStreetMap...
      </div>
    ),
  },
);

const QUICK_PIN_PRESETS = [
  { label: 'Alun-Alun Bandung (~3 km)', lat: -6.9218, lng: 107.6071 },
  { label: 'Dago / ITB (~6 km)', lat: -6.8915, lng: 107.6107 },
  { label: 'Lembang (~19 km)', lat: -6.8119, lng: 107.6177 },
  { label: 'Uji luar radius (> 25 km)', lat: -6.68, lng: 107.45 },
] as const;

export default function CheckoutPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user, hydrated: authHydrated } = useAuth();
  const cartHydrated = useCartStore((s) => s.hydrated);
  const hydrated = authHydrated && cartHydrated;

  const [catalog, setCatalog] = useState<Product[]>([]);
  const [basecamp, setBasecamp] = useState<Basecamp>(BASECAMP_PASIR_KOJA);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [redirectingOrderId, setRedirectingOrderId] = useState<string | null>(null);

  const loadCheckoutData = useCallback(async () => {
    setDataLoading(true);
    setLoadError(null);
    try {
      const [{ products }, bc] = await Promise.all([
        fetchCatalog(supabase),
        fetchBasecamp(supabase, 'pasir-koja'),
      ]);
      setCatalog(products);
      setBasecamp(bc);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data checkout.');
    } finally {
      setDataLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadCheckoutData();
  }, [loadCheckoutData]);

  const cart = useUserCart(user?.id ?? null);
  const clearCart = useCartStore((s) => s.clearCart);

  const [fulfillment, setFulfillment] = useState<FulfillmentType>('pickup');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [prefilled, setPrefilled] = useState(false);

  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);

  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>('deposit');
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [shortages, setShortages] = useState<StockShortage[]>([]);

  useEffect(() => {
    document.title = 'Pengambilan dan pembayaran | Samudra Adventure';
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace('/login?next=/checkout');
      return;
    }
    if (user.role === 'admin') {
      router.replace('/admin/orders');
      return;
    }
    if (!prefilled) {
      setCustomerName(user.fullName);
      setCustomerPhone(user.phone);
      setPrefilled(true);
    }
  }, [hydrated, user, prefilled, router]);

  const periodCheck = useMemo(() => {
    if (!cart.period) return null;
    return validateRentalPeriod(
      cart.period.pickupDate,
      cart.period.pickupHour,
      cart.period.returnDate,
      cart.period.returnHour,
    );
  }, [cart.period]);

  const hasValidPeriod = Boolean(periodCheck?.valid && periodCheck.nights);
  const nights = periodCheck?.valid && periodCheck.nights ? periodCheck.nights : 1;

  const resolvedLines = useMemo(() => {
    return cart.lines
      .map((line) => {
        const found = findVariantWithProduct(catalog, line.variantId);
        if (!found) return null;
        return { ...line, product: found.product, variant: found.variant };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart.lines, catalog]);

  const deliveryQuote = useMemo(() => {
    if (fulfillment !== 'delivery' || deliveryLat === null || deliveryLng === null) return null;
    return getDeliveryQuote(
      { lat: basecamp.lat, lng: basecamp.lng },
      { lat: deliveryLat, lng: deliveryLng },
    );
  }, [fulfillment, deliveryLat, deliveryLng, basecamp]);

  const deliveryFee =
    fulfillment === 'delivery' && deliveryQuote?.withinRadius ? deliveryQuote.fee : 0;

  const totals = calculateOrderTotals(
    resolvedLines.map((l) => ({
      kind: l.product.kind,
      unitPrice: l.product.price,
      quantity: l.quantity,
    })),
    nights,
    deliveryFee,
  );

  const hasRentalItems = totals.rentalSubtotal > 0;
  const effectivePlan: PaymentPlan = hasRentalItems ? paymentPlan : 'full';
  const planAmounts = calculatePaymentPlan(totals, effectivePlan);

  const isOutOfRadius = fulfillment === 'delivery' && deliveryQuote !== null && !deliveryQuote.withinRadius;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFieldErrors({});
    setSubmitError(null);
    setShortages([]);

    if (!user || !cart.period || !hasValidPeriod) {
      setSubmitError('Periode sewa tidak valid. Kembali ke keranjang untuk mengatur tanggal.');
      return;
    }

    const parsed = checkoutSchema.safeParse({
      fulfillment,
      customerName,
      customerPhone,
      deliveryAddress,
      deliveryNotes,
      deliveryLat,
      deliveryLng,
      paymentPlan: effectivePlan,
      termsAccepted,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        customerName: flat.customerName?.[0],
        customerPhone: flat.customerPhone?.[0],
        deliveryAddress: flat.deliveryAddress?.[0],
        deliveryNotes: flat.deliveryNotes?.[0],
        deliveryLat: flat.deliveryLat?.[0],
        termsAccepted: flat.termsAccepted?.[0],
      });
      setSubmitError('Periksa kembali bagian formulir yang ditandai merah.');
      return;
    }

    if (isOutOfRadius && deliveryQuote) {
      setSubmitError(
        `Titik antar ${deliveryQuote.distanceKm.toLocaleString('id-ID')} km dari basecamp. Pengantaran hanya sampai ${RENTAL_CONFIG.maxKm} km.`,
      );
      return;
    }

    let redirected = false;
    setSubmitting(true);
    try {
      const result = await createOrderViaRpc(supabase, {
        period: cart.period,
        fulfillment: parsed.data.fulfillment,
        basecampSlug: basecamp.slug,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        deliveryAddress: parsed.data.deliveryAddress,
        deliveryNotes: parsed.data.deliveryNotes,
        deliveryLat: parsed.data.deliveryLat,
        deliveryLng: parsed.data.deliveryLng,
        paymentPlan: effectivePlan,
        termsAccepted: true,
        items: resolvedLines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      });

      if (!result.ok) {
        setSubmitError(result.error);
        if (result.shortages) {
          setShortages(result.shortages);
        }
        return;
      }

      redirected = true;
      setRedirectingOrderId(result.orderId);
      clearCart(user.id, result.orderId);
      router.replace(`/orders/${result.orderId}/pay`);
    } finally {
      if (!redirected) {
        setSubmitting(false);
      }
    }
  }

  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap flex-1 py-8 pb-16">
        {redirectingOrderId ? (
          <LoadingNotice message="Pesanan berhasil dibuat. Membuka halaman pembayaran..." />
        ) : !hydrated || !user || user.role === 'admin' || dataLoading ? (
          <LoadingNotice message="Memuat halaman checkout..." />
        ) : loadError ? (
          <div className="mx-auto max-w-lg py-6">
            <EmptyOrErrorState
              title="Gagal memuat data checkout"
              description={loadError}
              action={
                <button type="button" onClick={() => void loadCheckoutData()} className="btn btn-primary">
                  Coba lagi
                </button>
              }
            />
          </div>
        ) : resolvedLines.length === 0 || !hasValidPeriod || !cart.period ? (
          <div className="mx-auto max-w-lg py-6">
            <h1 className="mb-4 text-[clamp(2rem,1.4rem+2vw,2.75rem)]">Checkout</h1>
            <EmptyOrErrorState
              title="Keranjang kosong atau tanggal belum dipilih"
              description="Tambahkan barang dan tentukan periode sewa terlebih dahulu sebelum checkout."
              action={
                <Link href="/cart" className="btn btn-primary">
                  Kembali ke keranjang
                </Link>
              }
            />
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]"
          >
            <div className="min-w-0 grid gap-4">
              <div>
                <StepProgress current={2} />
                <h1 className="m-0 text-[clamp(1.9rem,1.4rem+2vw,2.75rem)]">
                  Pengambilan dan pembayaran
                </h1>
              </div>

              {submitError && (
                <Notice tone="err">
                  <p className="m-0 font-semibold">{submitError}</p>
                  {shortages.length > 0 && (
                    <div className="mt-2">
                      <ul className="m-0 pl-5 text-xs">
                        {shortages.map((s) => (
                          <li key={s.variantId}>
                            {s.productName} ({s.variantName}): diminta {s.requested}, tersisa {s.available}.
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 mb-0">
                        <Link href="/cart" className="font-semibold underline">
                          Kembali ke keranjang untuk menyesuaikan
                        </Link>
                      </p>
                    </div>
                  )}
                </Notice>
              )}

              {/* 1. Fulfillment (FR-CHK-01..04) */}
              <section className="rounded-xl border border-line bg-surface p-5 sm:p-7">
                <fieldset className="m-0 border-0 p-0 min-w-0">
                  <legend className="mb-3.5 font-head text-[1.4rem]">Cara terima barang</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label
                      className={`grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-xl border-[1.5px] p-4 ${
                        fulfillment === 'pickup'
                          ? 'border-brand bg-brand-tint'
                          : 'border-line bg-surface hover:border-line-strong'
                      }`}
                    >
                      <input
                        type="radio"
                        name="fulfillment"
                        value="pickup"
                        checked={fulfillment === 'pickup'}
                        onChange={() => setFulfillment('pickup')}
                        className="mt-0.5 h-5 w-5 accent-brand"
                      />
                      <span>
                        <strong className="block text-sm font-bold">
                          Ambil di basecamp
                          {fulfillment === 'pickup' && (
                            <span className="ml-1 font-normal text-brand">(dipilih)</span>
                          )}
                        </strong>
                        <span className="text-xs text-muted">Tanpa ongkir (Rp 0).</span>
                      </span>
                    </label>

                    <label
                      className={`grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-xl border-[1.5px] p-4 ${
                        fulfillment === 'delivery'
                          ? 'border-brand bg-brand-tint'
                          : 'border-line bg-surface hover:border-line-strong'
                      }`}
                    >
                      <input
                        type="radio"
                        name="fulfillment"
                        value="delivery"
                        checked={fulfillment === 'delivery'}
                        onChange={() => setFulfillment('delivery')}
                        className="mt-0.5 h-5 w-5 accent-brand"
                      />
                      <span>
                        <strong className="block text-sm font-bold">
                          Diantar
                          {fulfillment === 'delivery' && (
                            <span className="ml-1 font-normal text-brand">(dipilih)</span>
                          )}
                        </strong>
                        <span className="text-xs text-muted">
                          Ongkir perkiraan sesuai jarak, maksimal {RENTAL_CONFIG.maxKm} km.
                        </span>
                      </span>
                    </label>
                  </div>

                  {fulfillment === 'pickup' ? (
                    <div className="mt-5 rounded-lg bg-surface-2 p-4 text-sm border border-line">
                      <p className="m-0 font-bold">{BASECAMP_PASIR_KOJA.name}</p>
                      <p className="m-0 mt-0.5">{BASECAMP_PASIR_KOJA.address}</p>
                      <p className="m-0 mt-2 text-xs text-muted">
                        Jadwal ambil: {formatJakartaDate(cart.period.pickupDate)} pukul{' '}
                        {formatHourSlot(cart.period.pickupHour)} WIB. Buka {STORE_CONFIG.hoursLabel}.{' '}
                        <a
                          href={STORE_CONFIG.mapsSearchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-brand underline"
                        >
                          Buka di Google Maps
                          <span className="sr-only"> (membuka tab baru)</span>
                        </a>
                      </p>
                    </div>
                  ) : (
                    <div className="mt-5 grid gap-4">
                      <div className="grid gap-1.5">
                        <label htmlFor="chk-addr" className="text-sm font-semibold">
                          Alamat lengkap pengantaran
                        </label>
                        <textarea
                          id="chk-addr"
                          autoComplete="street-address"
                          placeholder="Nama jalan, nomor rumah, RT/RW, kelurahan, patokan"
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          aria-invalid={fieldErrors.deliveryAddress ? 'true' : undefined}
                          className="input-control min-h-[96px] resize-y"
                          required
                        />
                        {fieldErrors.deliveryAddress && (
                          <span className="text-xs font-semibold text-danger">
                            Perlu diperbaiki: {fieldErrors.deliveryAddress}
                          </span>
                        )}
                      </div>

                      <div className="grid gap-1.5">
                        <label htmlFor="chk-notes" className="text-sm font-semibold">
                          Catatan untuk kurir (opsional)
                        </label>
                        <input
                          id="chk-notes"
                          type="text"
                          placeholder="Contoh: rumah pagar hijau, hubungi saat di depan gang"
                          value={deliveryNotes}
                          onChange={(e) => setDeliveryNotes(e.target.value)}
                          className="input-control"
                        />
                      </div>

                      <div className="grid gap-2">
                        <p className="m-0 text-sm font-semibold">Titik antar di peta</p>
                        <DeliveryMap
                          lat={deliveryLat}
                          lng={deliveryLng}
                          onSelect={(lat, lng) => {
                            setDeliveryLat(lat);
                            setDeliveryLng(lng);
                            setFieldErrors((prev) => ({ ...prev, deliveryLat: undefined }));
                          }}
                        />

                        {/* Keyboard-accessible pin alternatives & coordinate inputs (R-32) */}
                        <div className="flex flex-wrap gap-2 pt-1">
                          {QUICK_PIN_PRESETS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                setDeliveryLat(preset.lat);
                                setDeliveryLng(preset.lng);
                                setFieldErrors((prev) => ({ ...prev, deliveryLat: undefined }));
                              }}
                              className="btn btn-sm text-xs"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <label className="grid gap-1 text-xs font-semibold text-muted">
                            <span>Latitude</span>
                            <input
                              type="number"
                              step="0.0001"
                              placeholder="-6.9218"
                              value={deliveryLat ?? ''}
                              onChange={(e) => {
                                const v = Number.parseFloat(e.target.value);
                                setDeliveryLat(Number.isFinite(v) ? v : null);
                              }}
                              className="input-control text-sm !min-h-[44px]"
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-semibold text-muted">
                            <span>Longitude</span>
                            <input
                              type="number"
                              step="0.0001"
                              placeholder="107.6071"
                              value={deliveryLng ?? ''}
                              onChange={(e) => {
                                const v = Number.parseFloat(e.target.value);
                                setDeliveryLng(Number.isFinite(v) ? v : null);
                              }}
                              className="input-control text-sm !min-h-[44px]"
                            />
                          </label>
                        </div>

                        {fieldErrors.deliveryLat && (
                          <span role="alert" className="text-xs font-semibold text-danger">
                            Perlu diperbaiki: {fieldErrors.deliveryLat}
                          </span>
                        )}
                      </div>

                      {deliveryQuote && !deliveryQuote.withinRadius ? (
                        <Notice tone="err">
                          <p className="m-0">
                            <strong>
                              Titik antar {deliveryQuote.distanceKm.toLocaleString('id-ID')} km dari basecamp.
                            </strong>{' '}
                            Pengantaran hanya sampai {RENTAL_CONFIG.maxKm} km. Pilih titik lain atau ambil sendiri di {BASECAMP_PASIR_KOJA.name}.
                          </p>
                        </Notice>
                      ) : deliveryQuote ? (
                        <Notice tone="warn">
                          <p className="m-0">
                            <strong>
                              Ongkir (perkiraan): {formatRupiah(deliveryQuote.fee)}
                            </strong>{' '}
                            untuk jarak perkiraan jalan {deliveryQuote.distanceKm.toLocaleString('id-ID')} km dari {BASECAMP_PASIR_KOJA.name}. Toko dapat menyesuaikan ongkir akhir saat pengantaran (diselesaikan di tempat). Barang dikembalikan sendiri ke basecamp.
                          </p>
                        </Notice>
                      ) : (
                        <Notice tone="warn">
                          <p className="m-0">
                            Tarif perkiraan: {formatRupiah(RENTAL_CONFIG.baseFee)} untuk {RENTAL_CONFIG.baseKm} km pertama, lalu {formatRupiah(RENTAL_CONFIG.perKmFee)} per km (faktor jalan {RENTAL_CONFIG.roadFactor}x). Pengantaran tidak termasuk penjemputan balik.
                          </p>
                        </Notice>
                      )}
                    </div>
                  )}
                </fieldset>
              </section>

              {/* 2. Contact (FR-CHK-05) */}
              <section aria-labelledby="contact-title" className="rounded-xl border border-line bg-surface p-5 sm:p-7">
                <h2 id="contact-title" className="mb-3.5 text-[1.4rem]">
                  Kontak pemesan
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <label htmlFor="chk-name" className="text-sm font-semibold">
                      Nama lengkap
                    </label>
                    <input
                      id="chk-name"
                      type="text"
                      autoComplete="name"
                      placeholder="Nama Anda"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      aria-invalid={fieldErrors.customerName ? 'true' : undefined}
                      className="input-control"
                      required
                    />
                    {fieldErrors.customerName && (
                      <span className="text-xs font-semibold text-danger">
                        Perlu diperbaiki: {fieldErrors.customerName}
                      </span>
                    )}
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="chk-phone" className="text-sm font-semibold">
                      Nomor HP
                    </label>
                    <input
                      id="chk-phone"
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="08xxxxxxxxxx"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      aria-invalid={fieldErrors.customerPhone ? 'true' : undefined}
                      className="input-control"
                      required
                    />
                    {fieldErrors.customerPhone && (
                      <span className="text-xs font-semibold text-danger">
                        Perlu diperbaiki: {fieldErrors.customerPhone}
                      </span>
                    )}
                  </div>
                </div>
              </section>

              {/* 3. Payment Plan (FR-CHK-06) */}
              <section className="rounded-xl border border-line bg-surface p-5 sm:p-7">
                <fieldset className="m-0 border-0 p-0 min-w-0">
                  <legend className="mb-3.5 font-head text-[1.4rem]">Cara bayar</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label
                      className={`grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-xl border-[1.5px] p-4 ${
                        effectivePlan === 'deposit'
                          ? 'border-brand bg-brand-tint'
                          : 'border-line bg-surface hover:border-line-strong'
                      } ${!hasRentalItems ? 'opacity-50' : ''}`}
                    >
                      <input
                        type="radio"
                        name="paymentPlan"
                        value="deposit"
                        checked={effectivePlan === 'deposit'}
                        disabled={!hasRentalItems}
                        onChange={() => setPaymentPlan('deposit')}
                        className="mt-0.5 h-5 w-5 accent-brand"
                      />
                      <span>
                        <strong className="block text-sm font-bold">
                          DP 50%
                          {effectivePlan === 'deposit' && (
                            <span className="ml-1 font-normal text-brand">(dipilih)</span>
                          )}
                        </strong>
                        <span className="text-xs text-muted">
                          {hasRentalItems
                            ? 'Bayar 50% sewa sekarang, ditambah barang beli dan ongkir. Sisanya dibayar saat terima barang.'
                            : 'Hanya tersedia jika ada barang sewa di keranjang.'}
                        </span>
                      </span>
                    </label>

                    <label
                      className={`grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-xl border-[1.5px] p-4 ${
                        effectivePlan === 'full'
                          ? 'border-brand bg-brand-tint'
                          : 'border-line bg-surface hover:border-line-strong'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentPlan"
                        value="full"
                        checked={effectivePlan === 'full'}
                        onChange={() => setPaymentPlan('full')}
                        className="mt-0.5 h-5 w-5 accent-brand"
                      />
                      <span>
                        <strong className="block text-sm font-bold">
                          Bayar lunas
                          {effectivePlan === 'full' && (
                            <span className="ml-1 font-normal text-brand">(dipilih)</span>
                          )}
                        </strong>
                        <span className="text-xs text-muted">Bayar 100% total pesanan sekarang.</span>
                      </span>
                    </label>
                  </div>
                </fieldset>
              </section>

              {/* 4. Rental terms (FR-CHK-08) */}
              <section aria-labelledby="terms-title" className="rounded-xl border border-line bg-surface p-5 sm:p-7">
                <h2 id="terms-title" className="mb-3.5 text-[1.4rem]">
                  Aturan sewa
                </h2>
                <div className="grid grid-cols-[auto_1fr] items-start gap-3">
                  <input
                    id="chk-terms"
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => {
                      setTermsAccepted(e.target.checked);
                      setFieldErrors((prev) => ({ ...prev, termsAccepted: undefined }));
                    }}
                    aria-invalid={fieldErrors.termsAccepted ? 'true' : undefined}
                    className="mt-1 h-[22px] w-[22px] accent-brand"
                    required
                  />
                  <div>
                    <label htmlFor="chk-terms" className="font-bold text-sm sm:text-base">
                      Saya sudah membaca dan menyetujui 5 aturan sewa Samudra Adventure.
                    </label>
                    <ol className="mt-2 mb-0 grid gap-1 pl-5 text-xs sm:text-sm text-muted">
                      {RENTAL_RULES.map((rule) => (
                        <li key={rule.title}>
                          <strong className="text-ink">{rule.title}:</strong> {rule.body}
                        </li>
                      ))}
                    </ol>
                    <p className="mt-2 mb-0 text-xs text-muted">
                      Batas pengembalian pesanan ini: {formatJakartaDate(cart.period.returnDate)} paling lambat pukul 20.00 WIB.
                    </p>
                    {fieldErrors.termsAccepted && (
                      <p role="alert" className="mt-2 mb-0 text-xs font-semibold text-danger">
                        Perlu diperbaiki: {fieldErrors.termsAccepted}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </div>

            {/* Order Summary Sidebar (FR-CHK-07) */}
            <aside
              aria-labelledby="sum-title"
              className="rounded-xl bg-surface-2 p-5 sm:p-6 border border-line lg:sticky lg:top-24"
            >
              <h2 id="sum-title" className="mb-2 text-xl">
                Ringkasan pesanan
              </h2>
              <p className="m-0 mb-4 text-xs text-muted">
                {formatJakartaDate(cart.period.pickupDate, false)} {formatHourSlot(cart.period.pickupHour)} sampai{' '}
                {formatJakartaDate(cart.period.returnDate, false)} {formatHourSlot(cart.period.returnHour)} ({nights} malam).
              </p>

              <ul className="m-0 mb-4 list-none p-0 grid gap-1.5 border-b border-line pb-3 text-xs">
                {resolvedLines.map((l) => (
                  <li key={l.variantId} className="flex justify-between gap-2">
                    <span className="text-ink">
                      {l.product.name}
                      {l.variant.name !== 'Standar' ? ` (${l.variant.name})` : ''} x{l.quantity}
                    </span>
                    <span className="num text-muted">
                      {formatRupiah(
                        l.product.kind === 'sale'
                          ? l.product.price * l.quantity
                          : l.product.price * l.quantity * nights,
                      )}
                    </span>
                  </li>
                ))}
              </ul>

              <dl className="m-0 grid grid-cols-[1fr_auto] gap-y-2 text-sm">
                <dt className="pr-3 text-muted">Sewa ({nights} malam)</dt>
                <dd className="m-0 text-right num">{formatRupiah(totals.rentalSubtotal)}</dd>

                <dt className="pr-3 text-muted">Barang beli</dt>
                <dd className="m-0 text-right num">{formatRupiah(totals.saleSubtotal)}</dd>

                <dt className="pr-3 text-muted">
                  {fulfillment === 'delivery' ? 'Ongkir (perkiraan)' : 'Ongkir'}
                </dt>
                <dd className="m-0 text-right num">
                  {fulfillment === 'delivery' && !deliveryQuote
                    ? 'Pilih pin peta'
                    : isOutOfRadius
                      ? 'Di luar radius'
                      : formatRupiah(deliveryFee)}
                </dd>

                <dt className="border-t border-line-strong pt-2.5 pr-3 text-base font-bold text-ink">
                  Total
                </dt>
                <dd className="m-0 border-t border-line-strong pt-2.5 text-right text-base font-bold text-ink num">
                  {formatRupiah(totals.total)}
                </dd>
              </dl>

              <div className="mt-4 grid gap-1 rounded-xl border border-brand/25 bg-brand-tint px-4 py-3 text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-ink">Bayar sekarang</span>
                  <span className="text-lg font-bold text-brand num">
                    {formatRupiah(planAmounts.amountDueNow)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
                  <span>
                    {fulfillment === 'delivery' ? 'Bayar saat barang diterima' : 'Bayar saat ambil'}
                  </span>
                  <span className="font-semibold text-ink num">
                    {formatRupiah(planAmounts.amountDueAtPickup)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isOutOfRadius || submitting}
                className="btn btn-primary btn-lg w-full mt-5"
              >
                {submitting ? 'Membuat pesanan...' : 'Buat pesanan'}
              </button>
              <p className="mt-2.5 mb-0 text-xs text-muted">
                Stok ditahan selama {RENTAL_CONFIG.holdMinutes} menit sambil menunggu pembayaran.
              </p>
            </aside>
          </form>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
