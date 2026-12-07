import type { Metadata } from 'next';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { ProductDetailClient } from '@/components/shop/ProductDetailClient';
import { LoadingNotice } from '@/components/ui/Notice';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { fetchProductBySlug } from '@/lib/supabase/queries';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const product = await fetchProductBySlug(supabase, slug);
  if (!product) {
    return { title: 'Barang tidak ditemukan' };
  }
  return {
    title: product.name,
    description: product.description,
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const product = await fetchProductBySlug(supabase, slug);
  if (!product) {
    notFound();
  }

  return (
    <>
      <SiteHeader />
      <Suspense
        fallback={
          <main id="main" className="wrap flex-1 py-10">
            <LoadingNotice message="Memuat detail barang..." />
          </main>
        }
      >
        <ProductDetailClient initialProduct={product} />
      </Suspense>
      <SiteFooter />
    </>
  );
}
