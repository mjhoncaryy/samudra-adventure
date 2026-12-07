'use client';

import { use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Order } from '@/types/domain';
import { EmptyOrErrorState, LoadingNotice, StatusBadge } from '@/components/ui/Notice';
import {
  BASECAMP_PASIR_KOJA,
  buildGoogleMapsPinUrl,
  buildTelUrl,
  buildWhatsappUrl,
} from '@/lib/config/store';
import { formatPaymentProviderLabel, PAYMENT_METHOD_LABELS } from '@/lib/payments/types';
import { getEffectiveOrderStatus } from '@/lib/rental/availability';
import { formatJakartaDateTime } from '@/lib/rental/nights';
import { formatRupiah } from '@/lib/rental/pricing';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { fetchOrderById } from '@/lib/supabase/queries';

export default function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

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
    void loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    document.title = order
      ? `Detail ${order.orderNumber} | Admin Samudra Adventure`
      : 'Detail pesanan | Admin Samudra Adventure';
  }, [order]);

  if (loading) {
    return (
      <div className="wrap py-8">
        <LoadingNotice message="Memuat detail pesanan..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="wrap py-8">
        <EmptyOrErrorState
          title="Detail pesanan gagal dimuat"
          description={error}
          action={
            <button type="button" onClick={() => void loadOrder()} className="btn">
              Coba muat ulang
            </button>
          }
        />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="wrap py-8">
        <EmptyOrErrorState
          title="Pesanan tidak ditemukan"
          description="ID pesanan tidak ditemukan di server."
          action={
            <Link href="/admin/orders" className="btn">
              Kembali ke daftar pesanan
            </Link>
          }
        />
      </div>
    );
  }

  const effectiveStatus = getEffectiveOrderStatus(order);

  return (
    <div className="wrap grid gap-5">
      <div>
        <nav aria-label="Lokasi halaman" className="text-sm mb-2">
          <ol className="m-0 flex list-none gap-1.5 p-0 text-muted">
            <li>
              <Link href="/admin/orders" className="text-brand underline underline-offset-3">
                Pesanan masuk
              </Link>
            </li>
            <li aria-current="page" className="text-ink before:content-['/'] before:mr-1.5 before:text-muted">
              {order.orderNumber}
            </li>
          </ol>
        </nav>
        <h1 className="m-0 text-[clamp(1.8rem,1.3rem+1.8vw,2.5rem)] num">
          Pesanan {order.orderNumber}
        </h1>
        <p className="mt-1 mb-0 text-sm text-muted">
          Halaman ini hanya-baca (read-only); perubahan status pesanan tidak masuk cakupan MVP.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section
          aria-labelledby="who-title"
          className="rounded-xl border border-line bg-surface p-5 sm:p-6"
        >
          <h2 id="who-title" className="mb-4 text-xl">
            Pelanggan dan pengantaran
          </h2>
          <dl className="m-0 grid gap-y-2.5 sm:grid-cols-[max-content_1fr] sm:gap-x-5 text-sm">
            <dt className="text-muted">Nama</dt>
            <dd className="m-0 font-semibold">{order.customerName}</dd>

            <dt className="text-muted">Nomor HP</dt>
            <dd className="m-0">
              <strong className="num block mb-1.5">{order.customerPhone}</strong>
              <span className="flex flex-wrap gap-2">
                <a
                  href={buildWhatsappUrl(
                    order.customerPhone,
                    `Halo ${order.customerName}, ini dari Samudra Adventure terkait pesanan ${order.orderNumber}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm"
                >
                  WhatsApp
                  <span className="sr-only"> (membuka tab baru)</span>
                </a>
                <a href={buildTelUrl(order.customerPhone)} className="btn btn-sm">
                  Telepon
                </a>
              </span>
            </dd>

            <dt className="text-muted">Cara terima</dt>
            <dd className="m-0 font-semibold">
              {order.fulfillment === 'pickup'
                ? `Ambil di ${BASECAMP_PASIR_KOJA.name}`
                : `Diantar dari ${BASECAMP_PASIR_KOJA.name}`}
            </dd>

            {order.fulfillment === 'delivery' && (
              <>
                <dt className="text-muted">Alamat</dt>
                <dd className="m-0 font-semibold">{order.deliveryAddress}</dd>

                <dt className="text-muted">Catatan kurir</dt>
                <dd className="m-0">{order.deliveryNotes ?? 'Tidak ada'}</dd>

                <dt className="text-muted">Jarak</dt>
                <dd className="m-0 font-semibold num">
                  {order.deliveryDistanceKm !== null
                    ? `${order.deliveryDistanceKm.toLocaleString('id-ID')} km (perkiraan)`
                    : '-'}
                </dd>

                <dt className="text-muted">Ongkir</dt>
                <dd className="m-0 font-semibold num">
                  {formatRupiah(order.deliveryFee)} (perkiraan)
                </dd>

                {order.deliveryLat !== null && order.deliveryLng !== null && (
                  <>
                    <dt className="text-muted">Titik peta</dt>
                    <dd className="m-0">
                      <a
                        href={buildGoogleMapsPinUrl(order.deliveryLat, order.deliveryLng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-brand underline underline-offset-3"
                      >
                        Buka pin di Google Maps ({order.deliveryLat.toFixed(4)},{' '}
                        {order.deliveryLng.toFixed(4)})
                        <span className="sr-only"> (membuka tab baru)</span>
                      </a>
                    </dd>
                  </>
                )}
              </>
            )}
          </dl>
        </section>

        <section
          aria-labelledby="time-title"
          className="rounded-xl border border-line bg-surface p-5 sm:p-6"
        >
          <h2 id="time-title" className="mb-4 text-xl">
            Waktu sewa dan pembayaran
          </h2>
          <dl className="m-0 grid gap-y-2.5 sm:grid-cols-[max-content_1fr] sm:gap-x-5 text-sm">
            <dt className="text-muted">Status</dt>
            <dd className="m-0">
              <StatusBadge status={effectiveStatus} paymentPlan={order.paymentPlan} />
            </dd>

            <dt className="text-muted">Dibuat</dt>
            <dd className="m-0">{formatJakartaDateTime(order.createdAt)}</dd>

            <dt className="text-muted">
              {order.fulfillment === 'delivery' ? 'Diantar' : 'Ambil'}
            </dt>
            <dd className="m-0 font-semibold">{formatJakartaDateTime(order.pickupAt)}</dd>

            <dt className="text-muted">Kembali</dt>
            <dd className="m-0 font-semibold">
              {formatJakartaDateTime(order.returnAt)} (ke basecamp)
            </dd>

            <dt className="text-muted">Lama sewa</dt>
            <dd className="m-0 font-semibold">{order.nights} malam</dd>

            <dt className="text-muted">Setuju aturan</dt>
            <dd className="m-0">{formatJakartaDateTime(order.termsAcceptedAt)}</dd>

            <dt className="text-muted">Catatan bayar</dt>
            <dd className="m-0">
              {order.payment ? (
                <>
                  <span className="font-semibold">
                    {PAYMENT_METHOD_LABELS[order.payment.method]} (
                    {formatPaymentProviderLabel(order.payment.provider)})
                  </span>
                  {order.payment.status !== 'succeeded' && (
                    <span className="block text-xs text-muted">
                      Status gateway:{' '}
                      {order.payment.status === 'pending'
                        ? 'Menunggu scan QRIS'
                        : order.payment.status === 'expired'
                          ? 'Kedaluwarsa'
                          : 'Gagal / dibatalkan'}
                    </span>
                  )}
                  <span className="block text-xs text-muted num">
                    Ref: {order.payment.reference}
                  </span>
                  <span className="block text-xs text-muted">
                    Waktu: {formatJakartaDateTime(order.paidAt ?? order.payment.createdAt)}
                  </span>
                </>
              ) : (
                <span className="text-muted">Belum ada pembayaran</span>
              )}
            </dd>
          </dl>
        </section>
      </div>

      <section
        aria-labelledby="items-title"
        className="rounded-xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="items-title" className="mb-4 text-xl">
          Barang dipesan
        </h2>
        <div className="overflow-x-auto">
          <table className="data-table text-sm">
            <thead>
              <tr>
                <th scope="col">Barang</th>
                <th scope="col">Varian</th>
                <th scope="col">Jenis</th>
                <th scope="col" className="text-right">Harga snapshot</th>
                <th scope="col" className="text-right">Jumlah</th>
                <th scope="col" className="text-right">Malam</th>
                <th scope="col" className="text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td data-label="Barang" className="font-semibold">
                    {item.productName}
                  </td>
                  <td data-label="Varian">{item.variantName}</td>
                  <td data-label="Jenis">{item.kind === 'sale' ? 'Beli' : 'Sewa'}</td>
                  <td data-label="Harga" className="text-right num">
                    {formatRupiah(item.unitPrice)}
                  </td>
                  <td data-label="Jumlah" className="text-right num">
                    {item.quantity}
                  </td>
                  <td data-label="Malam" className="text-right num">
                    {item.kind === 'sale' ? '-' : item.nights}
                  </td>
                  <td data-label="Subtotal" className="text-right font-semibold num">
                    {formatRupiah(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="mt-5 mb-0 ml-auto grid max-w-[380px] grid-cols-[1fr_auto] gap-y-2 border-t border-line pt-4 text-sm">
          <dt className="pr-3 text-muted">Subtotal sewa</dt>
          <dd className="m-0 text-right num">{formatRupiah(order.rentalSubtotal)}</dd>
          <dt className="pr-3 text-muted">Subtotal beli</dt>
          <dd className="m-0 text-right num">{formatRupiah(order.saleSubtotal)}</dd>
          <dt className="pr-3 text-muted">Ongkir perkiraan</dt>
          <dd className="m-0 text-right num">{formatRupiah(order.deliveryFee)}</dd>
          <dt className="border-t border-line-strong pt-2 pr-3 text-base font-bold text-ink">
            Total
          </dt>
          <dd className="m-0 border-t border-line-strong pt-2 text-right text-base font-bold text-ink num">
            {formatRupiah(order.total)}
          </dd>
          <dt className="pr-3 text-muted">
            {effectiveStatus === 'paid' ? 'Sudah dibayar' : 'Harus dibayar awal'}
          </dt>
          <dd className="m-0 text-right font-semibold num">
            {formatRupiah(order.amountDueNow)}
          </dd>
          <dt className="pr-3 font-bold text-ink">
            {order.fulfillment === 'delivery' ? 'Sisa saat barang diterima' : 'Sisa saat ambil'}
          </dt>
          <dd className="m-0 text-right font-bold num">
            {formatRupiah(order.amountDueAtPickup)}
          </dd>
        </dl>
      </section>

      <div>
        <Link href="/admin/orders" className="btn">
          Kembali ke daftar pesanan
        </Link>
      </div>
    </div>
  );
}
