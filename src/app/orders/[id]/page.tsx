'use client';

import { use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Order } from '@/types/domain';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { EmptyOrErrorState, LoadingNotice, Notice, StatusBadge } from '@/components/ui/Notice';
import { useAuth } from '@/components/providers/AuthProvider';
import {
  BASECAMP_PASIR_KOJA,
  STORE_CONFIG,
  buildGoogleMapsPinUrl,
  buildWhatsappUrl,
} from '@/lib/config/store';
import { PAYMENT_METHOD_LABELS } from '@/lib/payments/types';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { fetchOrderById } from '@/lib/supabase/queries';
import { getEffectiveOrderStatus } from '@/lib/rental/availability';
import { formatJakartaDate, formatJakartaDateTime } from '@/lib/rental/nights';
import { formatRupiah } from '@/lib/rental/pricing';

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user, hydrated } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrderById(supabase, id);
      setOrder(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail pesanan.');
    } finally {
      setLoading(false);
    }
  }, [supabase, id]);

  useEffect(() => {
    document.title = order
      ? `Pesanan ${order.orderNumber} | Samudra Adventure`
      : 'Detail pesanan | Samudra Adventure';
  }, [order]);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(`/orders/${id}`)}`);
    } else {
      void loadOrder();
    }
  }, [hydrated, user, id, router, loadOrder]);

  const isOwner = Boolean(user && order && order.userId === user.id);
  const status = order ? getEffectiveOrderStatus(order) : 'expired';

  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap flex-1 py-10 pb-16">
        {!hydrated || !user || loading ? (
          <LoadingNotice message="Memuat detail pesanan..." />
        ) : error ? (
          <div className="mx-auto max-w-lg py-6">
            <EmptyOrErrorState
              title="Gagal memuat pesanan"
              description={error}
              action={
                <button type="button" onClick={() => void loadOrder()} className="btn btn-primary">
                  Coba lagi
                </button>
              }
            />
          </div>
        ) : !order || !isOwner ? (
          <div className="mx-auto max-w-lg py-6">
            <EmptyOrErrorState
              title="Pesanan tidak ditemukan"
              description="Pesanan ini tidak ada atau bukan milik akun Anda."
              action={
                <Link href="/orders" className="btn btn-primary">
                  Lihat pesanan saya
                </Link>
              }
            />
          </div>
        ) : (
          <div className="grid gap-5">
            <div className="grid grid-cols-[auto_1fr] items-center gap-4 rounded-2xl border border-line bg-surface-2 p-5 sm:p-6">
              {status === 'paid' && (
                <span
                  aria-hidden="true"
                  className="done-mark frame-chevron grid h-[62px] w-[62px] place-items-center bg-ok text-2xl font-bold text-white"
                >
                  ✓
                </span>
              )}
              <div>
                <h1 className="m-0 text-[clamp(1.7rem,1.35rem+1.6vw,2.45rem)]">
                  {status === 'paid'
                    ? 'Pembayaran diterima'
                    : status === 'pending_payment'
                      ? 'Menunggu pembayaran'
                      : 'Pesanan kedaluwarsa'}
                </h1>
                <p className="mt-1 mb-0 text-sm text-muted">
                  Nomor pesanan <strong className="text-ink num">{order.orderNumber}</strong>
                  {order.isExample ? ' (contoh pesanan untuk tampilan demo).' : '.'}
                </p>
              </div>
            </div>

            {status === 'pending_payment' && (
              <Notice tone="warn">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="m-0">
                    Pesanan ini belum dibayar. Selesaikan pembayaran sebelum stok dilepas.
                  </p>
                  <Link href={`/orders/${order.id}/pay`} className="btn btn-primary btn-sm">
                    Lanjut bayar
                  </Link>
                </div>
              </Notice>
            )}

            <div className="grid gap-5 md:grid-cols-2">
              <section
                aria-labelledby="when-title"
                className="rounded-xl border border-line bg-surface p-5 sm:p-6"
              >
                <h2 id="when-title" className="mb-4 text-xl">
                  Jadwal dan penerimaan
                </h2>
                <dl className="m-0 grid gap-y-2.5 sm:grid-cols-[max-content_1fr] sm:gap-x-5 text-sm">
                  <dt className="text-muted">Status</dt>
                  <dd className="m-0">
                    <StatusBadge status={status} paymentPlan={order.paymentPlan} />
                  </dd>
                  <dt className="text-muted">
                    {order.fulfillment === 'delivery' ? 'Diantar' : 'Ambil'}
                  </dt>
                  <dd className="m-0 font-semibold">{formatJakartaDateTime(order.pickupAt)}</dd>
                  <dt className="text-muted">Kembali</dt>
                  <dd className="m-0 font-semibold">
                    {formatJakartaDateTime(order.returnAt)}
                    <span className="block text-xs font-normal text-muted">
                      Batas pengembalian: {formatJakartaDate(order.returnAt)}, sebelum 20.00 WIB.
                    </span>
                  </dd>
                  <dt className="text-muted">Lama sewa</dt>
                  <dd className="m-0 font-semibold">{order.nights} malam</dd>
                  <dt className="text-muted">Cara terima</dt>
                  <dd className="m-0 font-semibold">
                    {order.fulfillment === 'pickup' ? (
                      <>
                        {BASECAMP_PASIR_KOJA.name}
                        <span className="block text-xs font-normal text-muted">
                          {BASECAMP_PASIR_KOJA.address}
                        </span>
                      </>
                    ) : (
                      <>
                        Diantar ke alamat Anda
                        {order.deliveryDistanceKm !== null && (
                          <span className="text-xs font-normal text-muted">
                            {' '}
                            (perkiraan {order.deliveryDistanceKm.toLocaleString('id-ID')} km)
                          </span>
                        )}
                        <span className="block text-xs font-normal text-muted">
                          {order.deliveryAddress}
                        </span>
                        {order.deliveryNotes && (
                          <span className="block text-xs font-normal text-muted">
                            Catatan: {order.deliveryNotes}
                          </span>
                        )}
                      </>
                    )}
                  </dd>
                </dl>

                <div className="mt-4">
                  <a
                    href={
                      order.fulfillment === 'delivery' &&
                      order.deliveryLat !== null &&
                      order.deliveryLng !== null
                        ? buildGoogleMapsPinUrl(order.deliveryLat, order.deliveryLng)
                        : STORE_CONFIG.mapsSearchUrl
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm"
                  >
                    Buka di Google Maps
                    <span className="sr-only"> (membuka tab baru)</span>
                  </a>
                </div>
              </section>

              <section
                aria-labelledby="money-title"
                className="rounded-xl border border-line bg-surface p-5 sm:p-6"
              >
                <h2 id="money-title" className="mb-4 text-xl">
                  Rincian barang dan pembayaran
                </h2>
                <dl className="m-0 grid grid-cols-[1fr_auto] gap-y-2.5 text-sm">
                  {order.items.map((item) => (
                    <div key={item.id} className="contents">
                      <dt className="pr-3 text-ink">
                        {item.productName}
                        {item.variantName !== 'Standar' ? ` (${item.variantName})` : ''} x{item.quantity}
                        <span className="block text-xs text-muted">
                          {item.kind === 'sale'
                            ? `${formatRupiah(item.unitPrice)} (beli)`
                            : `${formatRupiah(item.unitPrice)} / malam x ${item.nights} malam`}
                        </span>
                      </dt>
                      <dd className="m-0 text-right font-semibold num">
                        {formatRupiah(item.lineTotal)}
                      </dd>
                    </div>
                  ))}

                  {order.deliveryFee > 0 && (
                    <>
                      <dt className="pr-3 text-muted">Ongkir (perkiraan)</dt>
                      <dd className="m-0 text-right num">{formatRupiah(order.deliveryFee)}</dd>
                    </>
                  )}

                  <dt className="border-t border-line-strong pt-2.5 pr-3 text-base font-bold text-ink">
                    Total
                  </dt>
                  <dd className="m-0 border-t border-line-strong pt-2.5 text-right text-base font-bold text-ink num">
                    {formatRupiah(order.total)}
                  </dd>

                  {status === 'paid' && order.payment ? (
                    <>
                      <dt className="pr-3 text-muted">
                        Sudah dibayar ({PAYMENT_METHOD_LABELS[order.payment.method]}
                        {order.payment.provider === 'midtrans_sandbox'
                          ? ', Sandbox'
                          : order.payment.provider === 'dummy'
                            ? ', demo'
                            : ''}
                        )
                      </dt>
                      <dd className="m-0 text-right text-ok font-semibold num">
                        {formatRupiah(order.payment.amount)}
                      </dd>
                      <dt className="pr-3 font-bold text-ink">
                        {order.fulfillment === 'delivery'
                          ? 'Bayar saat barang diterima'
                          : 'Bayar saat ambil barang'}
                      </dt>
                      <dd className="m-0 text-right font-bold num">
                        {formatRupiah(order.amountDueAtPickup)}
                      </dd>
                    </>
                  ) : (
                    <>
                      <dt className="pr-3 text-muted">Tagihan awal</dt>
                      <dd className="m-0 text-right num">{formatRupiah(order.amountDueNow)}</dd>
                    </>
                  )}
                </dl>
              </section>
            </div>

            {/* Store contact block required by FR-LAND-07 */}
            <section
              aria-labelledby="help-title"
              className="rounded-xl border border-line bg-surface-2 p-5 sm:p-6"
            >
              <h2 id="help-title" className="mb-1 text-xl">
                Perlu bantuan atau ubah jadwal?
              </h2>
              <p className="mb-4 text-sm text-muted">
                Hubungi {STORE_CONFIG.brandName} dengan menyebut nomor pesanan{' '}
                <strong className="text-ink num">{order.orderNumber}</strong>.
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href={buildWhatsappUrl(
                    STORE_CONFIG.phoneRaw,
                    `Halo Samudra Adventure, saya ingin bertanya tentang pesanan ${order.orderNumber}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn"
                >
                  Chat WhatsApp
                  <span className="sr-only"> (membuka tab baru)</span>
                </a>
                <a href={STORE_CONFIG.telUrl} className="btn">
                  Telepon {STORE_CONFIG.phoneDisplay}
                </a>
                <Link href="/orders" className="btn btn-plain">
                  Lihat semua pesanan
                </Link>
              </div>
            </section>
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
