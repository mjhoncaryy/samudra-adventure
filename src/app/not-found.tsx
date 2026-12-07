import Link from 'next/link';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap flex-1 py-16">
        <div className="mx-auto grid max-w-md justify-items-center gap-3 rounded-xl border border-line bg-surface p-8 text-center">
          <h1 className="text-3xl m-0">Halaman tidak ditemukan</h1>
          <p className="text-sm text-muted m-0">
            Tautan yang Anda buka tidak tersedia atau sudah dipindahkan.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Link href="/shop" className="btn btn-primary">
              Lihat Katalog
            </Link>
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
