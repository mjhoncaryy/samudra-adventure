import { SiteHeader } from '@/components/ui/SiteHeader';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { LandingHero } from '@/components/landing/LandingHero';
import { LandingSections } from '@/components/landing/LandingSections';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { fetchCatalog } from '@/lib/supabase/queries';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const supabase = await createSupabaseServerClient();
  const { categories, products } = await fetchCatalog(supabase);

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <LandingHero productCount={products.length} />
        <LandingSections categories={categories} productCount={products.length} />
      </main>
      <SiteFooter />
    </>
  );
}
