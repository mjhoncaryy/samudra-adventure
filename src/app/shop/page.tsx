import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { ShopClient } from '@/components/shop/ShopClient';
import { LoadingNotice } from '@/components/ui/Notice';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { fetchCatalog } from '@/lib/supabase/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Katalog sewa',
  description:
    'Daftar 48 perlengkapan kemping dan hiking Samudra Adventure. Pilih tanggal untuk cek ketersediaan.',
};

export default async function ShopPage() {
  const supabase = await createSupabaseServerClient();
  let categories = [] as Awaited<ReturnType<typeof fetchCatalog>>['categories'];
  let products = [] as Awaited<ReturnType<typeof fetchCatalog>>['products'];
  let initialError: string | null = null;

  try {
    const res = await fetchCatalog(supabase);
    categories = res.categories;
    products = res.products;
  } catch (err) {
    initialError = err instanceof Error ? err.message : 'Gagal memuat katalog dari server.';
  }

  return (
    <>
      <SiteHeader />
      <Suspense
        fallback={
          <main id="main" className="wrap flex-1 py-10">
            <LoadingNotice message="Memuat katalog sewa..." />
          </main>
        }
      >
        <ShopClient
          initialCategories={categories}
          initialProducts={products}
          initialError={initialError}
        />
      </Suspense>
      <SiteFooter />
    </>
  );
}
