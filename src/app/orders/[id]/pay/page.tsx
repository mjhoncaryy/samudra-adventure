'use client';

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Order } from '@/types/domain';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { EmptyOrErrorState, LoadingNotice, Notice, StatusBadge } from '@/components/ui/Notice';
import { StepProgress } from '@/components/ui/StepProgress';
import { useAuth } from '@/components/providers/AuthProvider';
import { BASECAMP_PASIR_KOJA } from '@/lib/config/store';
import { createMidtransQrisPaymentProvider } from '@/lib/payments/midtrans-qris';
import { PaymentError, type QrisPaymentResult } from '@/lib/payments/types';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { fetchOrderById } from '@/lib/supabase/queries';
import { formatJakartaDateTime } from '@/lib/rental/nights';
import { formatRupiah } from '@/lib/rental/pricing';
import { useCartStore } from '@/stores/cart';
import { notify } from '@/stores/notify';

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function OrderPayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const paymentProvider = useMemo(() => createMidtransQrisPaymentProvider(supabase), [supabase]);
  const { user, hydrated } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [charge, setCharge] = useState<QrisPaymentResult | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const initRequestedForOrderRef = useRef<string | null>(null);
  const settledNotifiedRef = useRef(false);
  const terminalNotifiedRef = useRef(false);
  const orderNumberRef = useRef<string | null>(null);
  const restoreFromOrder = useCartStore((s) => s.restoreFromOrder);

  useEffect(() => {
    orderNumberRef.current = order?.orderNumber ?? null;
  }, [order?.orderNumber]);

  const notifyPaidAndRedirect = useCallback(
    (targetOrderId: string) => {
      if (!settledNotifiedRef.current) {
        settledNotifiedRef.current = true;
        const num = orderNumberRef.current;
        notify.modal({
          tone: 'ok',
          title: 'Pembayaran diterima',
          message: num
            ? `Pembayaran QRIS untuk pesanan ${num} sudah terkonfirmasi.`
            : 'Pembayaran QRIS pesanan Anda sudah terkonfirmasi.',
          closeLabel: 'Lihat detail',
        });
      }
      router.replace(`/orders/${targetOrderId}`);
    },
    [router],
  );

  const notifyTerminalStatus = useCallback(
    (nextStatus: 'expired' | 'cancelled', customMessage?: string) => {
      if (terminalNotifiedRef.current) return;
      terminalNotifiedRef.current = true;
      const num = orderNumberRef.current;
      const label = num ? `pesanan ${num}` : 'pesanan ini';
      notify.modal({
        tone: nextStatus === 'cancelled' ? 'err' : 'warn',
        title: nextStatus === 'cancelled' ? 'Pembayaran dibatalkan' : 'Waktu pembayaran habis',
        message:
          customMessage ??
          (nextStatus === 'cancelled'
            ? `Pembayaran untuk ${label} dibatalkan atau ditolak. Stok sudah dilepas kembali.`
            : `Waktu pembayaran untuk ${label} sudah habis (15 menit), sehingga stok dilepas kembali.`),
        closeLabel: 'Mengerti',
      });
    },
    [],
  );

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchOrderById(supabase, id);
      setOrder(data);
      if (data?.payment && data.payment.status === 'pending' && (data.payment.qrUrl || data.payment.qrString)) {
        setCharge({
          status: 'pending',
          orderId: data.id,
          provider: data.payment.provider,
          reference: data.payment.reference,
          gatewayOrderId: data.payment.gatewayOrderId ?? data.orderNumber,
          qrUrl: data.payment.qrUrl,
          qrString: data.payment.qrString,
          acquirer: data.payment.acquirer,
          amount: data.payment.amount,
          expiresAt: data.payment.expiresAt ?? data.expiresAt,
          isSandbox: data.payment.provider === 'midtrans_sandbox',
        });
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat pesanan.');
    } finally {
      setLoading(false);
    }
  }, [supabase, id]);

  useEffect(() => {
    document.title = order
      ? `Bayar QRIS ${order.orderNumber} | Samudra Adventure`
      : 'Bayar QRIS | Samudra Adventure';
  }, [order]);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(`/orders/${id}/pay`)}`);
    } else {
      void loadOrder();
    }
  }, [hydrated, user, id, router, loadOrder]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isOwner = Boolean(user && order && order.userId === user.id);
  const activeExpiresAt = charge?.expiresAt ?? order?.expiresAt ?? null;
  const remainingMs = activeExpiresAt ? new Date(activeExpiresAt).getTime() - nowMs : 0;
  const isExpired = Boolean(
    order &&
      (order.status === 'expired' ||
        order.status === 'cancelled' ||
        (order.status === 'pending_payment' && remainingMs <= 0)),
  );

  const generateQris = useCallback(
    async (targetOrderId: string) => {
      setQrLoading(true);
      setQrImgFailed(false);
      try {
        const res = await paymentProvider.createQris(targetOrderId);
        if (res.status === 'paid') {
          notifyPaidAndRedirect(targetOrderId);
          return;
        }
        if (res.status === 'expired') {
          setOrder((prev) => (prev ? { ...prev, status: 'expired' } : prev));
          notifyTerminalStatus('expired');
          return;
        }
        if (res.status === 'failed') {
          setOrder((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
          notifyTerminalStatus('cancelled', res.error ?? undefined);
          return;
        }
        setCharge(res);
      } catch (err) {
        if (err instanceof PaymentError) {
          if (err.expired) {
            setOrder((prev) => (prev ? { ...prev, status: 'expired' } : prev));
            notifyTerminalStatus('expired', err.message);
          } else if (err.cancelled) {
            setOrder((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
            notifyTerminalStatus('cancelled', err.message);
          } else {
            notify.toast({ tone: 'err', title: 'Gagal memuat QRIS', message: err.message });
          }
        } else {
          notify.toast({
            tone: 'err',
            title: 'Gagal membuat QRIS',
            message: 'Tekan tombol muat ulang QRIS untuk mencoba lagi.',
          });
        }
      } finally {
        setQrLoading(false);
      }
    },
    [paymentProvider, notifyPaidAndRedirect, notifyTerminalStatus],
  );

  // Auto-generate or fetch cached QRIS charge as soon as a payable pending order loads.
  useEffect(() => {
    if (!order || !isOwner || order.status !== 'pending_payment') return;
    if (Date.parse(order.expiresAt) <= Date.now()) return;
    if (charge?.qrUrl || charge?.qrString) return;
    if (initRequestedForOrderRef.current === order.id) return;

    initRequestedForOrderRef.current = order.id;
    void generateQris(order.id);
  }, [order, isOwner, charge, generateQris]);

  // Listen to Supabase Realtime for instant webhook settlement redirect.
  useEffect(() => {
    if (!order || !isOwner || order.status !== 'pending_payment') return;
    let active = true;

    const channel = supabase
      .channel(`order-pay-${order.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${order.id}`,
        },
        (payload) => {
          if (!active) return;
          const nextRow = payload.new as { status?: string } | null;
          if (!nextRow?.status) return;
          if (nextRow.status === 'paid') {
            notifyPaidAndRedirect(order.id);
          } else if (nextRow.status === 'expired' || nextRow.status === 'cancelled') {
            setOrder((prev) =>
              prev ? { ...prev, status: nextRow.status as Order['status'] } : prev,
            );
            notifyTerminalStatus(nextRow.status);
          }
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
  }, [supabase, order, isOwner, notifyPaidAndRedirect, notifyTerminalStatus]);

  async function handleCheckStatus() {
    if (!order || checking) return;
    setChecking(true);
    try {
      const res = await paymentProvider.syncStatus(order.id);
      if (res.status === 'paid') {
        notifyPaidAndRedirect(order.id);
        return;
      }
      if (res.status === 'expired') {
        setOrder((prev) => (prev ? { ...prev, status: 'expired' } : prev));
        notifyTerminalStatus('expired');
        return;
      }
      if (res.status === 'failed') {
        setOrder((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
        notifyTerminalStatus('cancelled', res.error ?? undefined);
        return;
      }
      if (res.qrUrl || res.qrString) {
        setCharge(res);
      }
      notify.toast({
        tone: 'warn',
        title: 'Pembayaran belum masuk',
        message: 'Jika Anda baru saja scan, tunggu beberapa detik lalu cek lagi.',
      });
    } catch (err) {
      if (err instanceof PaymentError) {
        if (err.expired) {
          setOrder((prev) => (prev ? { ...prev, status: 'expired' } : prev));
          notifyTerminalStatus('expired', err.message);
        } else {
          notify.toast({ tone: 'err', title: 'Gagal memeriksa status', message: err.message });
        }
      } else {
        notify.toast({
          tone: 'err',
          title: 'Gagal memeriksa status',
          message: 'Tidak dapat mengecek status pembayaran. Coba lagi.',
        });
      }
    } finally {
      setChecking(false);
    }
  }

  async function handleDownloadQr() {
    if (!charge?.qrUrl || !order) return;
    try {
      const res = await fetch(charge.qrUrl);
      if (!res.ok) throw new Error('fetch failed');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `QRIS-${order.orderNumber}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      notify.toast({ tone: 'ok', message: 'Gambar QRIS berhasil diunduh.' });
    } catch {
      window.open(charge.qrUrl, '_blank', 'noopener,noreferrer');
      notify.toast({ tone: 'warn', message: 'Gambar QRIS dibuka di tab baru.' });
    }
  }

  async function handleCopyQrUrl() {
    if (!charge?.qrUrl) return;
    try {
      await navigator.clipboard.writeText(charge.qrUrl);
      setCopiedUrl(true);
      notify.toast({ tone: 'ok', message: 'URL QR disalin ke clipboard.' });
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      notify.toast({
        tone: 'err',
        title: 'Gagal menyalin URL QR',
        message: 'Salin manual dengan klik kanan pada gambar QR.',
      });
    }
  }

  function handleRestoreCart() {
    if (!order) return;
    restoreFromOrder(order.id);
    notify.toast({ tone: 'ok', message: 'Barang dikembalikan ke keranjang.' });
    router.push('/cart');
  }

  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap flex-1 py-8 pb-16">
        {!hydrated || !user || loading ? (
          <LoadingNotice message="Memuat halaman pembayaran QRIS..." />
        ) : loadError ? (
          <div className="mx-auto max-w-lg py-6">
            <EmptyOrErrorState
              title="Gagal memuat pesanan"
              description={loadError}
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
              description="Pesanan tidak ada atau Anda tidak memiliki akses ke pesanan ini."
              action={
                <Link href="/orders" className="btn btn-primary">
                  Lihat pesanan saya
                </Link>
              }
            />
          </div>
        ) : order.status === 'paid' ? (
          <div className="mx-auto max-w-lg py-6">
            <EmptyOrErrorState
              title="Pesanan sudah dibayar"
              description={`Pesanan ${order.orderNumber} sudah berstatus dibayar. Tidak perlu melakukan pembayaran ulang.`}
              action={
                <Link href={`/orders/${order.id}`} className="btn btn-primary">
                  Lihat detail pesanan
                </Link>
              }
            />
          </div>
        ) : isExpired ? (
          <div className="mx-auto max-w-lg py-6">
            <EmptyOrErrorState
              title={order.status === 'cancelled' ? 'Pembayaran dibatalkan' : 'Waktu pembayaran habis'}
              description={
                order.status === 'cancelled'
                  ? `Pembayaran untuk pesanan ${order.orderNumber} dibatalkan atau ditolak. Stok sudah dilepas kembali.`
                  : `Pesanan ${order.orderNumber} tidak dibayar dalam 15 menit, sehingga stoknya sudah dilepas kembali.`
              }
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  <button type="button" onClick={handleRestoreCart} className="btn btn-primary">
                    Kembalikan barang ke keranjang
                  </button>
                  <Link href="/shop" className="btn">
                    Buka katalog
                  </Link>
                </div>
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 flex flex-col gap-4">
              <div>
                <StepProgress current={3} />
                <h1 className="m-0 text-[clamp(1.9rem,1.4rem+2vw,2.75rem)]">Bayar dengan QRIS</h1>
              </div>

              {charge?.isSandbox && (
                <Notice tone="warn" className="min-w-0">
                  <p className="m-0 break-words">
                    <strong>Mode uji coba (Midtrans Sandbox).</strong> Tidak ada uang sungguhan yang ditarik. Gunakan{' '}
                    <a
                      href="https://simulator.sandbox.midtrans.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold underline underline-offset-3"
                    >
                      Midtrans Payment Simulator
                    </a>{' '}
                    (menu QRIS) untuk menyimulasikan scan dan pembayaran.
                  </p>
                </Notice>
              )}

              {/* Amount & live countdown */}
              <section
                aria-labelledby="due-title"
                className="rounded-xl border border-line bg-surface p-5 sm:p-7"
              >
                <h2 id="due-title" className="mb-1 text-xl">
                  Yang dibayar sekarang
                </h2>
                <p className="m-0 text-3xl font-bold num">{formatRupiah(order.amountDueNow)}</p>
                <p className="mt-1.5 mb-0 text-sm text-muted">
                  {order.paymentPlan === 'deposit'
                    ? `DP 50% sewa${order.saleSubtotal > 0 ? ` + barang beli (${formatRupiah(order.saleSubtotal)})` : ''}${order.deliveryFee > 0 ? ` + ongkir perkiraan (${formatRupiah(order.deliveryFee)})` : ''}. Sisa ${formatRupiah(order.amountDueAtPickup)} dibayar saat ${order.fulfillment === 'delivery' ? 'barang diterima' : 'mengambil barang'}.`
                    : 'Pembayaran penuh (lunas). Tidak ada sisa tagihan saat pengambilan.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                  <StatusBadge status="pending_payment" />
                  <span
                    role="timer"
                    aria-live="off"
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-semibold ${
                      remainingMs <= 180000
                        ? 'border-danger/50 bg-surface-2 text-danger'
                        : 'border-brand/25 bg-brand-tint text-ink'
                    }`}
                  >
                    Sisa waktu:{' '}
                    <strong className="num text-danger">{formatCountdown(remainingMs)}</strong>
                  </span>
                </div>
              </section>

              {/* Dynamic Midtrans QRIS display */}
              <section
                aria-labelledby="qris-title"
                className="min-w-0 rounded-xl border border-line bg-surface p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 id="qris-title" className="m-0 text-xl">
                      Pindai kode QRIS
                    </h2>
                    <p className="mt-1 mb-0 text-xs text-muted">
                      Nominal otomatis terkunci sebesar {formatRupiah(order.amountDueNow)}.
                      {realtimeLive ? ' Status diperbarui otomatis setelah bayar.' : ''}
                    </p>
                  </div>
                  <span className="inline-flex items-center rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs font-bold tracking-wide text-ink">
                    QRIS
                  </span>
                </div>

                {qrLoading && !charge?.qrUrl ? (
                  <div className="grid justify-items-center gap-3 py-8">
                    <div
                      className="h-[248px] w-[248px] animate-pulse rounded-2xl border border-line bg-surface-2"
                      aria-hidden="true"
                    />
                    <p className="m-0 text-sm text-muted">Membuat kode QRIS dinamis...</p>
                  </div>
                ) : charge?.qrUrl && !qrImgFailed ? (
                  <div className="flex flex-col items-center gap-4 min-w-0">
                    {/* Solid white card keeps QR quiet zone scannable in both light and dark modes */}
                    <div className="max-w-full rounded-2xl border border-line bg-white p-3.5 sm:p-4 shadow-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={charge.qrUrl}
                        alt={`Kode QRIS untuk pesanan ${order.orderNumber} sebesar ${formatRupiah(order.amountDueNow)}`}
                        width={240}
                        height={240}
                        onError={() => setQrImgFailed(true)}
                        className="block h-auto w-[min(220px,100%)] sm:h-[248px] sm:w-[248px] object-contain"
                      />
                    </div>

                    <div className="flex w-full flex-wrap justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleDownloadQr()}
                        className="btn btn-sm"
                      >
                        Unduh QRIS
                      </button>
                      {charge.isSandbox && (
                        <button
                          type="button"
                          onClick={() => void handleCopyQrUrl()}
                          className={`btn btn-sm ${copiedUrl ? 'btn-ok' : 'btn-plain'}`}
                        >
                          {copiedUrl ? '✓ URL QR tersalin' : 'Salin URL QR'}
                        </button>
                      )}
                    </div>

                    {charge.reference && (
                      <p className="m-0 w-full max-w-full text-xs text-muted num text-center break-all">
                        Ref transaksi: {charge.reference}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface-2 p-6 text-center">
                    <p className="m-0 text-sm text-muted">
                      {qrImgFailed
                        ? 'Gambar QRIS gagal ditampilkan dari server Midtrans.'
                        : 'Kode QRIS belum tersedia.'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        disabled={qrLoading}
                        onClick={() => void generateQris(order.id)}
                        className="btn btn-primary btn-sm"
                      >
                        {qrLoading ? 'Membuat QRIS...' : 'Muat ulang QRIS'}
                      </button>
                      {charge?.qrUrl && qrImgFailed && (
                        <a
                          href={charge.qrUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-sm"
                        >
                          Buka gambar QR
                        </a>
                      )}
                    </div>
                  </div>
                )}

                <ol className="mt-6 mb-0 grid gap-1.5 border-t border-line pt-4 pl-5 text-xs text-muted">
                  <li>
                    Buka aplikasi bank atau e-wallet yang mendukung QRIS (BCA mobile, Livin&apos;, BRImo, GoPay, OVO, DANA, ShopeePay, dll.).
                  </li>
                  <li>
                    Pilih <strong>Scan QRIS</strong> lalu arahkan kamera ke kode di atas (atau unggah gambar dari tombol <strong>Unduh QRIS</strong>).
                  </li>
                  <li>
                    Pastikan penerima <strong>Samudra Adventure</strong> dan nominal{' '}
                    <strong className="num text-ink">{formatRupiah(order.amountDueNow)}</strong>, lalu konfirmasi bayar.
                  </li>
                </ol>
              </section>
            </div>

            <aside
              aria-labelledby="sum-title"
              className="rounded-xl bg-surface-2 p-5 sm:p-6 border border-line lg:sticky lg:top-24"
            >
              <h2 id="sum-title" className="mb-3 text-xl">
                Detail pesanan
              </h2>
              <dl className="m-0 grid grid-cols-[1fr_auto] gap-y-2 text-sm">
                <dt className="pr-3 text-muted">Nomor</dt>
                <dd className="m-0 text-right font-semibold num">{order.orderNumber}</dd>
                <dt className="pr-3 text-muted">Metode</dt>
                <dd className="m-0 text-right font-semibold">QRIS</dd>
                <dt className="pr-3 text-muted">Ambil</dt>
                <dd className="m-0 text-right">{formatJakartaDateTime(order.pickupAt, true)}</dd>
                <dt className="pr-3 text-muted">Kembali</dt>
                <dd className="m-0 text-right">{formatJakartaDateTime(order.returnAt, true)}</dd>
                <dt className="pr-3 text-muted">Cara terima</dt>
                <dd className="m-0 text-right">
                  {order.fulfillment === 'pickup' ? BASECAMP_PASIR_KOJA.name : 'Diantar'}
                </dd>
                <dt className="border-t border-line-strong pt-2.5 pr-3 text-base font-bold text-ink">
                  Total
                </dt>
                <dd className="m-0 border-t border-line-strong pt-2.5 text-right text-base font-bold text-ink num">
                  {formatRupiah(order.total)}
                </dd>
                <dt className="pr-3 font-bold text-ink">Bayar sekarang</dt>
                <dd className="m-0 text-right font-bold text-brand num">
                  {formatRupiah(order.amountDueNow)}
                </dd>
              </dl>

              <button
                type="button"
                disabled={checking || qrLoading}
                onClick={() => void handleCheckStatus()}
                className="btn btn-primary w-full mt-5"
              >
                {checking ? 'Memeriksa status...' : 'Saya sudah bayar, cek status'}
              </button>
              <p className="mt-2.5 mb-0 text-xs text-muted text-center">
                Halaman akan otomatis berpindah setelah pembayaran terkonfirmasi.
              </p>
            </aside>
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
