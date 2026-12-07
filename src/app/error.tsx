'use client';

import Link from 'next/link';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap flex-1 py-16">
        <div className="mx-auto grid max-w-md justify-items-center gap-3 rounded-xl border border-line bg-surface p-8 text-center">
          <h1 className="m-0 text-2xl">Terjadi kesalahan saat memuat halaman</h1>
          <p className="m-0 text-sm text-muted">
            Coba muat ulang halaman. Jika masih bermasalah, kembali ke beranda atau katalog.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => reset()} className="btn btn-primary">
              Coba lagi
            </button>
            <Link href="/" className="btn">
              Ke beranda
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
