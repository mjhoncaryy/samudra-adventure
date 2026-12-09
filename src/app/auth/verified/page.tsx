'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AuthShell } from '@/components/auth/AuthShell';
import { LoadingNotice } from '@/components/ui/Notice';
import { isSafeNextPath } from '@/lib/validation/schemas';

const PRODUCTION_SITE_URL = 'https://samudra-adventure.web.id';
const REDIRECT_SECONDS = 4;

function VerifiedPageInner() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const [secondsLeft, setSecondsLeft] = useState(REDIRECT_SECONDS);

  const targetUrl =
    isSafeNextPath(nextParam) && nextParam !== '/' && nextParam !== '/shop'
      ? `${PRODUCTION_SITE_URL}${nextParam}`
      : PRODUCTION_SITE_URL;

  useEffect(() => {
    document.title = 'Email berhasil diverifikasi | Samudra Adventure';
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) {
      window.location.assign(targetUrl);
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, targetUrl]);

  return (
    <AuthShell>
      <div className="notify-modal-in flex flex-col items-center text-center gap-3.5 py-2">
        <span
          aria-hidden="true"
          className="grid h-14 w-14 place-items-center rounded-full border-2 border-ok text-2xl font-bold leading-none text-ok"
        >
          ✓
        </span>
        <h1 className="m-0 text-[1.6rem] tracking-[-0.02em] text-ink">
          Verifikasi email berhasil
        </h1>
        <p role="status" className="m-0 text-sm leading-relaxed text-muted">
          Akun Samudra Adventure Anda sudah aktif. Mengalihkan otomatis ke{' '}
          <strong className="font-semibold text-ink whitespace-nowrap">samudra-adventure.web.id</strong>{' '}
          {secondsLeft > 0 ? (
            <>
              dalam <span className="font-semibold text-ink num">{secondsLeft}</span> detik...
            </>
          ) : (
            'sekarang...'
          )}
        </p>
        <a href={targetUrl} className="btn btn-primary w-full mt-2">
          Buka samudra-adventure.web.id
        </a>
      </div>
    </AuthShell>
  );
}

export default function EmailVerifiedPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center bg-bg p-6">
          <LoadingNotice message="Memuat status verifikasi..." />
        </div>
      }
    >
      <VerifiedPageInner />
    </Suspense>
  );
}
