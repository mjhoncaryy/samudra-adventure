'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { FulfillmentType, Order, OrderStatus } from '@/types/domain';
import { EmptyOrErrorState, LoadingNotice, StatusBadge } from '@/components/ui/Notice';
import { getEffectiveOrderStatus } from '@/lib/rental/availability';
import { formatJakartaDateTime, parseJakartaIsoToParts } from '@/lib/rental/nights';
import { formatRupiah } from '@/lib/rental/pricing';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { fetchOrderById, fetchOrders } from '@/lib/supabase/queries';
import { notify } from '@/stores/notify';

type StatusFilter = OrderStatus | 'all';
type FulfillmentFilter = FulfillmentType | 'all';

export default function AdminOrdersPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newlyPaidIds, setNewlyPaidIds] = useState<string[]>([]);
  const [realtimeLive, setRealtimeLive] = useState(false);

  const statusByIdRef = useRef<Map<string, OrderStatus>>(new Map());

  // FR-ADM-03: default filter status = paid, sorted by pickup date ascending.
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('paid');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<FulfillmentFilter>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    document.title = 'Pesanan masuk | Admin Samudra Adventure';
  }, []);

  useEffect(() => {
    const map = new Map<string, OrderStatus>();
    for (const o of orders) {
      map.set(o.id, o.status);
    }
    statusByIdRef.current = map;
  }, [orders]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchOrders(supabase);
      setOrders(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar pesanan.';
      setError(msg);
      notify.toast({ tone: 'err', title: 'Gagal memuat pesanan', message: msg });
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  // FR-ADM-04: Supabase Realtime subscription on public.orders for newly paid orders.
  useEffect(() => {
    let active = true;

    const channel = supabase
      .channel('admin-orders-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        (payload) => {
          if (!active) return;

          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string } | null;
            if (oldRow?.id) {
              setOrders((prev) => prev.filter((o) => o.id !== oldRow.id));
              setNewlyPaidIds((prev) => prev.filter((id) => id !== oldRow.id));
            }
            return;
          }

          const newRow = payload.new as { id?: string; status?: string } | null;
          const orderId = newRow?.id;
          if (!orderId) return;

          const prevStatus = statusByIdRef.current.get(orderId);
          const becamePaid = newRow.status === 'paid' && prevStatus !== 'paid';

          void fetchOrderById(supabase, orderId)
            .then((fresh) => {
              if (!active || !fresh) return;
              setOrders((prev) => {
                const idx = prev.findIndex((o) => o.id === fresh.id);
                if (idx === -1) return [fresh, ...prev];
                const next = [...prev];
                next[idx] = fresh;
                return next;
              });
              if (becamePaid) {
                setNewlyPaidIds((prev) => (prev.includes(fresh.id) ? prev : [...prev, fresh.id]));
                notify.toast({
                  tone: 'ok',
                  title: 'Pesanan baru dibayar',
                  message: `${fresh.orderNumber} (${fresh.customerName})`,
                  action: { label: 'Lihat detail', href: `/admin/orders/${fresh.id}` },
                  durationMs: 8000,
                });
              }
            })
            .catch(() => {
              // Ignore transient refetch failure; admin can hit Muat ulang.
            });
        },
      )
      .subscribe((status) => {
        if (!active) return;
        setRealtimeLive(status === 'SUBSCRIBED');
      });

    return () => {
      active = false;
      setRealtimeLive(false);
      void supabase.removeChannel(channel);
    };
  }, [supabase]);

  function acknowledgeNewOrders() {
    setNewlyPaidIds([]);
    notify.toast({ tone: 'ok', message: 'Semua pesanan baru ditandai sudah dibaca.' });
  }

  const newSet = useMemo(() => new Set(newlyPaidIds), [newlyPaidIds]);

  const counts = useMemo(() => {
    const nowMs = Date.now();
    let paid = 0;
    let pending = 0;
    let delivery = 0;
    for (const o of orders) {
      const st = getEffectiveOrderStatus(o, nowMs);
      if (st === 'paid') {
        paid += 1;
        if (o.fulfillment === 'delivery') delivery += 1;
      } else if (st === 'pending_payment') {
        pending += 1;
      }
    }
    return { paid, pending, delivery };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const nowMs = Date.now();
    return orders
      .map((order) => ({
        order,
        effectiveStatus: getEffectiveOrderStatus(order, nowMs),
      }))
      .filter(({ order, effectiveStatus }) => {
        if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;
        if (fulfillmentFilter !== 'all' && order.fulfillment !== fulfillmentFilter) return false;
        const pickupParts = parseJakartaIsoToParts(order.pickupAt);
        if (fromDate && pickupParts && pickupParts.date < fromDate) return false;
        if (toDate && pickupParts && pickupParts.date > toDate) return false;
        return true;
      })
      .sort((a, b) => new Date(a.order.pickupAt).getTime() - new Date(b.order.pickupAt).getTime());
  }, [orders, statusFilter, fulfillmentFilter, fromDate, toDate]);

  function resetFilters() {
    setStatusFilter('paid');
    setFulfillmentFilter('all');
    setFromDate('');
    setToDate('');
  }

  const hasCustomFilter =
    statusFilter !== 'paid' || fulfillmentFilter !== 'all' || fromDate !== '' || toDate !== '';

  return (
    <div className="wrap">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="mb-1 text-[clamp(1.8rem,1.3rem+1.8vw,2.6rem)]">Pesanan masuk</h1>
          <p className="m-0 text-sm text-muted">
            Diurutkan dari tanggal ambil terdekat (yang keluar lebih dulu ada di atas). Pesanan baru yang dibayar otomatis muncul dengan penanda hijau.
            {realtimeLive ? ' · Realtime aktif' : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {newlyPaidIds.length > 0 && (
            <button
              type="button"
              onClick={() => acknowledgeNewOrders()}
              className="btn btn-sm"
            >
              Tandai sudah dibaca ({newlyPaidIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={loading}
            className="btn btn-sm btn-plain"
          >
            {loading ? 'Memuat...' : 'Muat ulang'}
          </button>
        </div>
      </div>

      {/* Live counts calculated strictly from actual store records (no invented deltas, R-17) */}
      <dl className="mt-5 mb-0 grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <dt className="text-xs font-semibold text-muted">Dibayar</dt>
          <dd className="m-0 mt-0.5 font-head text-2xl font-bold text-ok num">{counts.paid}</dd>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <dt className="text-xs font-semibold text-muted">Menunggu bayar</dt>
          <dd className="m-0 mt-0.5 font-head text-2xl font-bold text-ink num">{counts.pending}</dd>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <dt className="text-xs font-semibold text-muted">Perlu diantar</dt>
          <dd className="m-0 mt-0.5 font-head text-2xl font-bold text-brand num">{counts.delivery}</dd>
        </div>
      </dl>

      {/* Filters (FR-ADM-03) */}
      <form
        aria-label="Saring pesanan"
        onSubmit={(e) => e.preventDefault()}
        className="my-5 flex flex-wrap items-end gap-3 rounded-xl bg-surface-2 p-4 border border-line"
      >
        <label className="grid gap-1.5 min-w-[160px] flex-1 text-sm font-semibold">
          <span>Status</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="input-control text-sm"
          >
            <option value="paid">Dibayar</option>
            <option value="pending_payment">Menunggu pembayaran</option>
            <option value="expired">Kedaluwarsa</option>
            <option value="cancelled">Dibatalkan</option>
            <option value="all">Semua</option>
          </select>
        </label>

        <label className="grid gap-1.5 min-w-[160px] flex-1 text-sm font-semibold">
          <span>Cara terima</span>
          <select
            value={fulfillmentFilter}
            onChange={(e) => setFulfillmentFilter(e.target.value as FulfillmentFilter)}
            className="input-control text-sm"
          >
            <option value="all">Semua</option>
            <option value="pickup">Ambil di basecamp</option>
            <option value="delivery">Diantar</option>
          </select>
        </label>

        <label className="grid gap-1.5 min-w-[155px] flex-1 text-sm font-semibold">
          <span>Ambil dari tanggal</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="input-control text-sm"
          />
        </label>

        <label className="grid gap-1.5 min-w-[155px] flex-1 text-sm font-semibold">
          <span>Sampai tanggal</span>
          <input
            type="date"
            min={fromDate || undefined}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="input-control text-sm"
          />
        </label>

        {hasCustomFilter && (
          <button type="button" onClick={resetFilters} className="btn btn-plain">
            Atur ulang
          </button>
        )}
      </form>

      {loading && orders.length === 0 ? (
        <LoadingNotice message="Memuat daftar pesanan dari server..." />
      ) : error ? (
        <EmptyOrErrorState
          title="Pesanan gagal dimuat"
          description={error}
          action={
            <button type="button" onClick={() => void loadOrders()} className="btn">
              Coba muat ulang
            </button>
          }
        />
      ) : filteredOrders.length === 0 ? (
        <EmptyOrErrorState
          title="Tidak ada pesanan yang cocok dengan filter"
          description="Ubah filter status menjadi Semua atau lebarkan rentang tanggal pengambilan."
          action={
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setFulfillmentFilter('all');
                setFromDate('');
                setToDate('');
              }}
              className="btn"
            >
              Tampilkan semua pesanan
            </button>
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="data-table text-sm">
              <caption className="sr-only">Daftar pesanan masuk, urut tanggal ambil terdekat</caption>
              <thead>
                <tr>
                  <th scope="col">Nomor & dibuat</th>
                  <th scope="col">Pelanggan & HP</th>
                  <th scope="col">Ambil</th>
                  <th scope="col">Kembali</th>
                  <th scope="col">Terima</th>
                  <th scope="col" className="text-right">Total</th>
                  <th scope="col" className="text-right">Dibayar</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map(({ order, effectiveStatus }) => {
                  const isNew = newSet.has(order.id) && effectiveStatus === 'paid';
                  const paidAmount = effectiveStatus === 'paid' ? order.amountDueNow : 0;
                  return (
                    <tr key={order.id} className={isNew ? 'is-new' : undefined}>
                      <td data-label="Nomor" className="whitespace-nowrap">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="font-semibold text-brand underline underline-offset-3 num"
                        >
                          {order.orderNumber}
                        </Link>
                        {isNew && (
                          <span className="block text-xs font-bold text-ok">Baru masuk</span>
                        )}
                        <span className="block text-xs text-muted">
                          {formatJakartaDateTime(order.createdAt, true)}
                        </span>
                      </td>
                      <td data-label="Pelanggan">
                        <span className="font-semibold">{order.customerName}</span>
                        <span className="block text-xs text-muted num">{order.customerPhone}</span>
                      </td>
                      <td data-label="Ambil" className="whitespace-nowrap">
                        {formatJakartaDateTime(order.pickupAt, true)}
                      </td>
                      <td data-label="Kembali" className="whitespace-nowrap">
                        {formatJakartaDateTime(order.returnAt, true)}
                        <span className="block text-xs text-muted">{order.nights} malam</span>
                      </td>
                      <td data-label="Terima">
                        {order.fulfillment === 'pickup' ? (
                          'Ambil di Pasir Koja'
                        ) : (
                          <>
                            Diantar
                            {order.deliveryDistanceKm !== null && (
                              <span className="block text-xs text-muted num">
                                {order.deliveryDistanceKm.toLocaleString('id-ID')} km
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td data-label="Total" className="text-right font-semibold num">
                        {formatRupiah(order.total)}
                      </td>
                      <td data-label="Dibayar" className="text-right num">
                        <span className="font-semibold">{formatRupiah(paidAmount)}</span>
                        <span className="block text-xs text-muted">
                          {order.paymentPlan === 'deposit'
                            ? `DP, sisa ${formatRupiah(order.amountDueAtPickup)}`
                            : 'Lunas'}
                        </span>
                      </td>
                      <td data-label="Status">
                        <StatusBadge status={effectiveStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted">
            Menampilkan {filteredOrders.length} dari {orders.length} pesanan. Status pesanan hanya-baca (read-only) untuk MVP.
          </p>
        </>
      )}
    </div>
  );
}
