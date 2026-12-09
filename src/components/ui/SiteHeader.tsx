'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { selectCartItemCount, useCartStore } from '@/stores/cart';
import { notify } from '@/stores/notify';
import { ThemeToggle } from './ThemeSync';

export function confirmLogout(onConfirm: () => Promise<void>) {
  notify.modal({
    tone: 'warn',
    title: 'Keluar dari akun?',
    message: 'Anda perlu masuk kembali untuk mengakses keranjang, pesanan, atau profil.',
    closeLabel: 'Tidak',
    action: {
      label: 'Ya, keluar',
      onClick: () => {
        void onConfirm();
      },
    },
  });
}

export function ProfileIconLink({
  active = false,
  fullName,
}: {
  active?: boolean;
  fullName?: string;
}) {
  return (
    <Link
      href="/profile"
      className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border motion-safe:transition-colors shrink-0 ${
        active
          ? 'border-brand bg-brand-tint text-brand'
          : 'border-line text-ink hover:border-line-strong hover:bg-surface-2'
      }`}
      aria-label="Profil akun"
      aria-current={active ? 'page' : undefined}
      title={fullName ? `Profil (${fullName})` : 'Profil akun'}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M20 21a8 8 0 0 0-16 0" />
      </svg>
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const { user, hydrated, signOut } = useAuth();
  const cartCount = useCartStore((s) => selectCartItemCount(s, user?.id ?? null));

  const role = hydrated ? (user?.role ?? 'guest') : 'guest';

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Subtle 2px scroll-progress bar along the bottom border of the sticky header (MOTION 2).
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const top = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrolled(top > 12);
      setScrollProgress(docHeight > 80 ? Math.min(1, Math.max(0, top / docHeight)) : 0);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    }
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [menuOpen]);

  function handleLogout() {
    setMenuOpen(false);
    confirmLogout(signOut);
  }

  const isShop = pathname === '/shop' || pathname.startsWith('/shop/');
  const isCart = pathname === '/cart';
  const isOrders = pathname === '/orders' || pathname.startsWith('/orders/');
  const isProfile = pathname === '/profile';
  const isLogin = pathname === '/login';
  const isRegister = pathname === '/register';
  const isAdminOrders = pathname === '/admin/orders' || pathname.startsWith('/admin/orders/');
  const isAdminProducts = pathname === '/admin/products';

  const navLinkClass = (active: boolean) =>
    `relative inline-flex min-h-[44px] items-center px-3.5 text-[0.94rem] font-semibold no-underline whitespace-nowrap rounded-lg ${
      active
        ? 'text-brand bg-brand-tint after:absolute after:inset-x-3 after:bottom-1 after:h-[2px] after:rounded-full after:bg-brand'
        : 'text-ink hover:bg-surface-2 hover:text-brand'
    }`;

  const mobileLinkClass = (active: boolean) =>
    `flex min-h-[44px] items-center px-3.5 rounded-lg font-semibold no-underline ${
      active ? 'text-brand bg-brand-tint' : 'text-ink hover:bg-surface-2'
    }`;

  return (
    <>
      {/* Single frosted glass element in the app when scrolled (within R-10 dose cap of 1-2 elements). */}
      <header
        className={`sticky top-0 z-30 border-b border-line transition-colors ${
          scrolled ? 'bg-bg/88 backdrop-blur-md' : 'bg-bg'
        }`}
      >
        <div className="wrap flex min-h-[64px] md:min-h-[72px] items-center gap-2 sm:gap-4">
          <Link
            href={role === 'admin' ? '/admin/orders' : '/'}
            className="mr-auto inline-flex min-h-[44px] items-center shrink-0 rounded-lg"
          >
            <Image
              src="/img/logo-navy.png"
              alt="Samudra Adventure, ke beranda"
              width={505}
              height={98}
              priority
              className="brand-img w-[96px] min-[400px]:w-[116px] sm:w-[148px] md:w-[172px] h-auto"
            />
          </Link>

          {/* Desktop navigation (PRD Section 5 exact role links) */}
          <nav className="hidden md:flex items-center gap-1.5" aria-label="Menu utama">
            {role === 'guest' && (
              <>
                <Link href="/shop" className={navLinkClass(isShop)} aria-current={isShop ? 'page' : undefined}>
                  Katalog
                </Link>
                <Link href="/login" prefetch={false} className={navLinkClass(isLogin)} aria-current={isLogin ? 'page' : undefined}>
                  Masuk
                </Link>
                <Link
                  href="/register"
                  prefetch={false}
                  className="btn btn-sm ml-1"
                  aria-current={isRegister ? 'page' : undefined}
                >
                  Daftar
                </Link>
              </>
            )}

            {role === 'customer' && (
              <>
                <Link href="/shop" className={navLinkClass(isShop)} aria-current={isShop ? 'page' : undefined}>
                  Katalog
                </Link>
                <Link href="/cart" className={navLinkClass(isCart)} aria-current={isCart ? 'page' : undefined}>
                  Keranjang
                  {cartCount > 0 && (
                    <span
                      className="ml-1.5 inline-grid min-w-[22px] h-[22px] place-items-center rounded-full bg-brand px-1.5 text-xs font-bold text-on-brand num"
                      aria-label={`${cartCount} barang di keranjang`}
                    >
                      {cartCount}
                    </span>
                  )}
                </Link>
                <Link href="/orders" className={navLinkClass(isOrders)} aria-current={isOrders ? 'page' : undefined}>
                  Pesanan Saya
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-[0.94rem] font-semibold text-ink hover:bg-surface-2 hover:text-danger whitespace-nowrap"
                >
                  Keluar
                </button>
              </>
            )}

            {role === 'admin' && (
              <>
                <Link
                  href="/admin/orders"
                  className={navLinkClass(isAdminOrders)}
                  aria-current={isAdminOrders ? 'page' : undefined}
                >
                  Pesanan
                </Link>
                <Link
                  href="/admin/products"
                  className={navLinkClass(isAdminProducts)}
                  aria-current={isAdminProducts ? 'page' : undefined}
                >
                  Barang
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-[0.94rem] font-semibold text-ink hover:bg-surface-2 hover:text-danger whitespace-nowrap"
                >
                  Keluar
                </button>
              </>
            )}

            <div className="ml-1 flex items-center gap-1.5 border-l border-line pl-2.5">
              {role !== 'guest' && <ProfileIconLink active={isProfile} fullName={user?.fullName} />}
              <ThemeToggle />
            </div>
          </nav>

          {/* Mobile quick links + accessible menu toggle */}
          <div className="flex md:hidden items-center gap-1 shrink-0">
            {role === 'customer' && (
              <Link
                href="/cart"
                className="inline-flex min-h-[44px] items-center rounded-lg px-1.5 min-[400px]:px-2 text-[0.82rem] min-[400px]:text-sm font-semibold text-ink no-underline hover:bg-surface-2 whitespace-nowrap"
                aria-current={isCart ? 'page' : undefined}
              >
                Keranjang
                {cartCount > 0 && (
                  <span
                    className="ml-1 inline-grid min-w-[18px] h-[18px] place-items-center rounded-full bg-brand px-1 text-[0.7rem] font-bold text-on-brand num"
                    aria-label={`${cartCount} barang`}
                  >
                    {cartCount}
                  </span>
                )}
              </Link>
            )}
            {role !== 'guest' && <ProfileIconLink active={isProfile} fullName={user?.fullName} />}
            <div className="relative">
              <button
                ref={triggerRef}
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-controls="mobile-nav-panel"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border-[1.5px] border-line-strong bg-surface px-2.5 min-[400px]:px-3 text-[0.82rem] min-[400px]:text-sm font-semibold text-ink hover:border-brand whitespace-nowrap"
              >
                Menu
                <span
                  aria-hidden="true"
                  className={`inline-block h-[7px] w-[7px] border-r-2 border-b-2 border-current transition-transform ${
                    menuOpen ? 'translate-y-[2px] rotate-[225deg]' : '-translate-y-[2px] rotate-45'
                  }`}
                />
              </button>

              {menuOpen && (
                <div
                  ref={panelRef}
                  id="mobile-nav-panel"
                  className="absolute right-0 top-[calc(100%+8px)] z-40 grid w-[min(82vw,264px)] gap-1 rounded-2xl border border-line bg-surface p-2"
                  style={{ boxShadow: 'var(--shadow)' }}
                >
                  <nav className="grid gap-0.5" aria-label="Menu utama (ponsel)">
                    {role === 'guest' && (
                      <>
                        <Link href="/shop" className={mobileLinkClass(isShop)} aria-current={isShop ? 'page' : undefined}>
                          Katalog
                        </Link>
                        <Link href="/login" prefetch={false} className={mobileLinkClass(isLogin)} aria-current={isLogin ? 'page' : undefined}>
                          Masuk
                        </Link>
                        <Link href="/register" prefetch={false} className={mobileLinkClass(isRegister)} aria-current={isRegister ? 'page' : undefined}>
                          Daftar
                        </Link>
                      </>
                    )}
                    {role === 'customer' && (
                      <>
                        <Link href="/shop" className={mobileLinkClass(isShop)} aria-current={isShop ? 'page' : undefined}>
                          Katalog
                        </Link>
                        <Link href="/cart" className={mobileLinkClass(isCart)} aria-current={isCart ? 'page' : undefined}>
                          Keranjang {cartCount > 0 ? `(${cartCount})` : ''}
                        </Link>
                        <Link href="/orders" className={mobileLinkClass(isOrders)} aria-current={isOrders ? 'page' : undefined}>
                          Pesanan Saya
                        </Link>
                        <Link href="/profile" className={mobileLinkClass(isProfile)} aria-current={isProfile ? 'page' : undefined}>
                          Profil
                        </Link>
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="flex min-h-[44px] w-full items-center rounded-lg px-3.5 text-left font-semibold text-ink hover:bg-surface-2 hover:text-danger"
                        >
                          Keluar
                        </button>
                      </>
                    )}
                    {role === 'admin' && (
                      <>
                        <Link
                          href="/admin/orders"
                          className={mobileLinkClass(isAdminOrders)}
                          aria-current={isAdminOrders ? 'page' : undefined}
                        >
                          Pesanan
                        </Link>
                        <Link
                          href="/admin/products"
                          className={mobileLinkClass(isAdminProducts)}
                          aria-current={isAdminProducts ? 'page' : undefined}
                        >
                          Barang
                        </Link>
                        <Link href="/profile" className={mobileLinkClass(isProfile)} aria-current={isProfile ? 'page' : undefined}>
                          Profil
                        </Link>
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="flex min-h-[44px] w-full items-center rounded-lg px-3.5 text-left font-semibold text-ink hover:bg-surface-2 hover:text-danger"
                        >
                          Keluar
                        </button>
                      </>
                    )}
                  </nav>
                  <div className="mt-1 border-t border-line pt-2 px-1">
                    <ThemeToggle />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Reading progress indicator bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-[-1px] h-[2px] origin-left bg-brand"
          style={{
            transform: `scaleX(${scrollProgress})`,
            opacity: scrollProgress > 0.01 ? 1 : 0,
            transition: 'opacity 0.2s ease',
          }}
        />
      </header>
    </>
  );
}
