'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { SiteHeader } from '@/components/ui/SiteHeader';

interface AuthShellProps {
  children: ReactNode;
}

export function AuthShell({ children }: AuthShellProps) {
  return (
    <>
      <SiteHeader />
      <main
        id="main"
        className="flex flex-1 items-center justify-center bg-bg px-4 py-10 sm:py-16"
      >
        <div className="w-full max-w-[400px] rounded-2xl border border-line bg-surface p-6 sm:p-8">
          {children}
        </div>
      </main>
      <footer className="border-t border-line bg-bg py-5 text-[0.85rem] text-muted">
        <div className="wrap flex flex-wrap items-center justify-between gap-2">
          <span>&copy; 2026 Samudra Adventure</span>
          <Link href="/#lokasi" className="font-medium text-brand underline underline-offset-3">
            Lokasi basecamp
          </Link>
        </div>
      </footer>
    </>
  );
}

/* Eye glyph communicates password visibility toggle state (R-04). */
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
