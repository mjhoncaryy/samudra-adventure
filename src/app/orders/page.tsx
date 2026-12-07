'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Order } from '@/types/domain';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { EmptyOrErrorState, LoadingNotice, StatusBadge } from '@/components/ui/Notice';
import { useAuth } from '@/components/providers/AuthProvider';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { fetchOrders } from '@/lib/supabase/queries';
import { getEffectiveOrderStatus } from '@/lib/rental/availability';
import { formatJakartaDateTime } from '@/lib/rental/nights';
import { formatRupiah } from '@/lib/rental/pricing';

export default function OrdersHistoryPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user, hydrated } = useAuth();
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!user || user.role === 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchOrders(supabase);
      setMyOrders(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat pesanan.');
    } finally {
      setLoading(false);
    }
  }, [supabase, user]);

  useEffect(() => {
    document.title = 'Pesanan saya | Samudra Adventure';
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace('/login?next=/orders');
    } else if (user.role === 'admin') {
      router.replace('/admin/orders');
    } else {
      void loadOrders();
    }
  }, [hydrated, user, router, loadOrders]);

  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap flex-1 py-8 pb-16">
        <h1 className="mb-2 text-[clamp(2rem,1.4rem+2vw,2.75rem)]">Pesanan saya</h1>
        <p className="mb-6 text-sm text-muted">
          Diurutkan dari pesanan terbaru. Klik nomor pesanan untuk melihat detail.
        </p>

        {!hydrated || !user || user.role === 'admin' || loading ? (
          <LoadingNotice message="Memuat riwayat pesanan..." />
        ) : error ? (
          <EmptyOrErrorState
            title="Gagal memuat pesanan"
            description={error}
            action={
              <button type="button" onClick={() => void loadOrders()} className="btn btn-primary">
                Coba lagi
              </button>
            }
          />
        ) : myOrders.length === 0 ? (
          <EmptyOrErrorState
            title="Belum ada pesanan"
            description="Pesanan yang sudah Anda buat akan tampil di sini, lengkap dengan jadwal ambil dan kembali."
            action={
              <Link href="/shop" className="btn btn-primary">
                Pilih barang di katalog
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="data-table text-sm">
              <caption className="sr-only">Daftar pesanan milik Anda</caption>
              <thead>
                <tr>
                  <th scope="col">Nomor</th>
                  <th scope="col">Ambil</th>
                  <th scope="col">Kembali</th>
                  <th scope="col">Barang</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {myOrders.map((order) => {
                  const status = getEffectiveOrderStatus(order);
                  const targetHref =
                    status === 'pending_payment' ? `/orders/${order.id}/pay` : `/orders/${order.id}`;
                  const itemsSummary = order.items
                    .map((i) => `${i.productName}${i.quantity > 1 ? ` x${i.quantity}` : ''}`)
                    .join(', ');
                  return (
                    <tr key={order.id}>
                      <td data-label="Nomor" className="whitespace-nowrap">
                        <Link
                          href={targetHref}
                          className="font-semibold text-brand underline underline-offset-3 num"
                        >
                          {order.orderNumber}
                        </Link>
                        {order.isExample && (
                          <span className="block text-xs text-muted">Contoh demo</span>
                        )}
                      </td>
                      <td data-label="Ambil">{formatJakartaDateTime(order.pickupAt, true)}</td>
                      <td data-label="Kembali">
                        {formatJakartaDateTime(order.returnAt, true)}
                        <span className="block text-xs text-muted">{order.nights} malam</span>
                      </td>
                      <td data-label="Barang">{itemsSummary}</td>
                      <td data-label="Status">
                        <StatusBadge status={status} paymentPlan={order.paymentPlan} />
                        {status === 'pending_payment' && (
                          <span className="block mt-1">
                            <Link
                              href={`/orders/${order.id}/pay`}
                              className="text-xs font-semibold text-brand underline"
                            >
                              Bayar sekarang
                            </Link>
                          </span>
                        )}
                      </td>
                      <td data-label="Total" className="text-right font-semibold num">
                        {formatRupiah(order.total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
