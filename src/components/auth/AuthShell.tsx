'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { SiteHeader } from '@/components/ui/SiteHeader';
import AnimatedContent from '@/components/reactbits/AnimatedContent';

export interface AuthHighlight {
  label: string;
  value: string;
}

interface AuthShellProps {
  mode: 'login' | 'register';
  switchHref: string;
  imageSrc: string;
  imageAlt: string;
  imagePosition?: string;
  eyebrow: string;
  visualTitle: string;
  visualSubtitle: string;
  highlights: AuthHighlight[];
  reverseDesktop?: boolean;
  children: ReactNode;
}

export function AuthShell({
  mode,
  switchHref,
  imageSrc,
  imageAlt,
  imagePosition = 'object-center',
  eyebrow,
  visualTitle,
  visualSubtitle,
  highlights,
  reverseDesktop = false,
  children,
}: AuthShellProps) {
  const loginHref = mode === 'login' ? '/login' : switchHref;
  const registerHref = mode === 'register' ? '/register' : switchHref;

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1 bg-surface-2/60 py-6 sm:py-10 lg:py-12">
        <div className="wrap">
          <div
            className="mx-auto grid max-w-[1040px] overflow-hidden rounded-[22px] sm:rounded-[28px] border border-line bg-surface lg:grid-cols-[1.06fr_1fr]"
            style={{ boxShadow: 'var(--shadow)' }}
          >
            {/* Atmospheric nature visual panel (compact banner on mobile, full column on desktop) */}
            <div
              className={`group relative isolate min-h-[190px] sm:min-h-[225px] lg:min-h-[600px] overflow-hidden bg-panel-scrim text-white ${
                reverseDesktop ? 'lg:order-2' : 'lg:order-1'
              }`}
            >
              <Image
                src={imageSrc}
                alt={imageAlt}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 540px"
                className={`object-cover ${imagePosition} motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-out group-hover:scale-[1.04]`}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(var(--panel-scrim-rgb), 0.36) 0%, rgba(var(--panel-scrim-rgb), 0.32) 38%, rgba(var(--panel-scrim-rgb), 0.88) 100%)',
                }}
              />

              {/* Top quiet back link */}
              <div className="relative z-10 flex items-center justify-between p-4 sm:p-6 lg:p-8">
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/25 bg-panel-scrim/80 px-3.5 text-xs font-semibold text-white no-underline hover:border-white/60 hover:bg-panel-scrim"
                >
                  <span aria-hidden="true">‹</span>
                  Beranda
                </Link>
                <span className="rounded-lg border border-white/20 bg-panel-scrim/75 px-2.5 py-1 text-[0.72rem] font-semibold tracking-[0.02em] text-panel-kicker">
                  Pasir Koja · Bandung
                </span>
              </div>

              {/* Bottom editorial caption & real PRD highlights */}
              <div className="relative z-10 mt-auto flex flex-col justify-end px-5 pb-5 pt-6 sm:px-7 sm:pb-6 lg:absolute lg:inset-x-0 lg:bottom-0 lg:p-9">
                <p className="m-0 text-xs sm:text-sm font-semibold text-panel-kicker">
                  {eyebrow}
                </p>
                <p className="mt-1.5 mb-0 max-w-[26ch] font-head text-xl sm:text-2xl lg:text-[1.85rem] font-bold leading-[1.18] tracking-[-0.02em] text-white">
                  {visualTitle}
                </p>
                <p className="mt-2 mb-0 hidden sm:block max-w-[38ch] text-sm leading-relaxed text-panel-sub">
                  {visualSubtitle}
                </p>

                <dl className="mt-6 mb-0 hidden lg:grid grid-cols-3 gap-3 border-t border-white/20 pt-5">
                  {highlights.map((item) => (
                    <div key={item.label} className="min-w-0">
                      <dt className="text-[0.72rem] font-medium text-panel-sub/90">
                        {item.label}
                      </dt>
                      <dd className="m-0 mt-0.5 font-head text-sm font-bold text-white num">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            {/* Form column */}
            <div
              className={`flex flex-col justify-center bg-surface px-5 py-7 sm:px-9 sm:py-10 lg:px-11 lg:py-11 ${
                reverseDesktop ? 'lg:order-1' : 'lg:order-2'
              }`}
            >
              <AnimatedContent
                trigger="mount"
                distance={14}
                duration={0.42}
                className="mx-auto w-full max-w-[420px]"
              >
                {/* Segmented mode switcher (44px tap targets) */}
                <nav
                  aria-label="Pilih halaman akun"
                  className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2 p-1"
                >
                  <Link
                    href={loginHref}
                    aria-current={mode === 'login' ? 'page' : undefined}
                    className={`inline-flex min-h-[44px] items-center justify-center rounded-lg text-sm font-semibold no-underline transition-colors ${
                      mode === 'login'
                        ? 'bg-brand text-on-brand'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Masuk
                  </Link>
                  <Link
                    href={registerHref}
                    aria-current={mode === 'register' ? 'page' : undefined}
                    className={`inline-flex min-h-[44px] items-center justify-center rounded-lg text-sm font-semibold no-underline transition-colors ${
                      mode === 'register'
                        ? 'bg-brand text-on-brand'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Daftar akun
                  </Link>
                </nav>

                {children}
              </AnimatedContent>
            </div>
          </div>
        </div>
      </main>
      <footer className="border-t border-line bg-bg py-5 text-[0.85rem] text-muted">
        <div className="wrap flex flex-wrap items-center justify-between gap-2">
          <span>&copy; 2026 Samudra Adventure.</span>
          <Link href="/#lokasi" className="font-medium text-brand underline underline-offset-3">
            Kontak dan lokasi basecamp
          </Link>
        </div>
      </footer>
    </>
  );
}

/* Purposeful UI glyph communicating password visibility toggle (R-04). */
function EyeGlyph({ visible }: { visible: boolean }) {
  return visible ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 3l18 18M10.58 10.58a2 2 0 102.83 2.83M9.88 5.09A9.77 9.77 0 0112 4.85c5.2 0 9 4.5 10 7.15a13.4 13.4 0 01-3.36 4.71M6.61 6.61A13.6 13.6 0 002 12c1 2.65 4.8 7.15 10 7.15 1.56 0 3.02-.38 4.32-1.03"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 12c1-2.65 4.8-7.15 10-7.15S21 9.35 22 12c-1 2.65-4.8 7.15-10 7.15S3 14.65 2 12z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  placeholder?: string;
  hasError?: boolean;
  describedBy?: string;
}

export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  placeholder,
  hasError,
  describedBy,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={hasError ? 'true' : undefined}
        aria-describedby={describedBy}
        className="input-control !pr-12"
        required
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'}
        aria-pressed={visible}
        className="absolute right-1 top-1/2 -translate-y-1/2 inline-grid h-11 w-11 place-items-center rounded-lg text-muted hover:text-ink"
      >
        <EyeGlyph visible={visible} />
      </button>
    </div>
  );
}
