'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { ThemeToggle } from '@/components/ui/ThemeSync';
import { ProfileIconLink, confirmLogout } from '@/components/ui/SiteHeader';
import { LoadingNotice } from '@/components/ui/Notice';
import { useAuth } from '@/components/providers/AuthProvider';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, hydrated, signOut } = useAuth();

  // PRD FR-ADM-01 & Section 9.3: /admin/* is reachable only when role = 'admin'; redirect others to /.
  useEffect(() => {
    if (!hydrated) return;
    if (!user || user.role !== 'admin') {
      router.replace('/');
    }
  }, [hydrated, user, router]);

  function handleLogout() {
    confirmLogout(signOut);
  }

  const isOrders = pathname === '/admin/orders' || pathname.startsWith('/admin/orders/');
  const isProducts = pathname === '/admin/products';

  const linkClass = (active: boolean) =>
    `inline-flex min-h-[44px] items-center px-3.5 text-sm font-semibold no-underline whitespace-nowrap rounded-lg ${
      active
        ? 'text-brand bg-brand-tint'
        : 'text-ink hover:bg-surface-2 hover:text-brand'
    }`;

  if (!hydrated || !user || user.role !== 'admin') {
    return (
      <main id="main" className="wrap flex-1 py-16">
        <LoadingNotice message="Memeriksa akses admin..." />
      </main>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-bg">
        <div className="wrap flex min-h-[64px] flex-wrap items-center gap-3 py-1.5 sm:py-0">
          <Link href="/admin/orders" className="inline-flex min-h-[44px] items-center shrink-0">
            <Image
              src="/img/logo-navy.png"
              alt="Samudra Adventure, panel admin"
              width={505}
              height={98}
              priority
              className="brand-img w-[132px] sm:w-[150px] h-auto"
            />
          </Link>

          <span className="hidden sm:inline-block border-l border-line pl-3 text-xs font-semibold text-muted mr-auto">
            Panel admin
          </span>

          <nav
            aria-label="Menu admin"
            className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-1 border-t border-line pt-1 sm:border-t-0 sm:pt-0 ml-auto"
          >
            <div className="flex items-center gap-1">
              <Link
                href="/admin/orders"
                className={linkClass(isOrders)}
                aria-current={isOrders ? 'page' : undefined}
              >
                Pesanan
              </Link>
              <Link
                href="/admin/products"
                className={linkClass(isProducts)}
                aria-current={isProducts ? 'page' : undefined}
              >
                Barang
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-ink hover:bg-surface-2"
              >
                Keluar
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <ProfileIconLink fullName={user.fullName} />
              <ThemeToggle />
            </div>
          </nav>
        </div>
      </header>

      <main id="main" className="flex-1 py-7 pb-16">
        {children}
      </main>

      <footer className="border-t border-line py-5 text-[0.85rem] text-muted">
        <div className="wrap flex flex-wrap items-center justify-between gap-3">
          <span>Samudra Adventure, panel admin. Hanya untuk akun dengan peran admin.</span>
          <Link href="/shop" className="text-brand underline underline-offset-3">
            Lihat katalog publik
          </Link>
        </div>
      </footer>
    </>
  );
}
