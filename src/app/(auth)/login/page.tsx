'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthShell, PasswordInput } from '@/components/auth/AuthShell';
import { useAuth } from '@/components/providers/AuthProvider';
import { LoadingNotice } from '@/components/ui/Notice';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { translateAuthError } from '@/lib/supabase/queries';
import { isSafeNextPath, loginSchema } from '@/lib/validation/schemas';
import { notify } from '@/stores/notify';

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const callbackError = searchParams.get('error');

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user, hydrated, refreshProfile } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const shownQueryNoticeRef = useRef<string | null>(null);

  useEffect(() => {
    document.title = 'Masuk | Samudra Adventure';
  }, []);

  useEffect(() => {
    const key = `${callbackError ?? ''}|${nextParam ?? ''}`;
    if (shownQueryNoticeRef.current === key) return;
    if (callbackError === 'auth_callback_failed') {
      shownQueryNoticeRef.current = key;
      notify.toast({
        tone: 'err',
        title: 'Verifikasi gagal',
        message: 'Tautan verifikasi tidak valid atau kedaluwarsa. Coba masuk atau minta tautan baru.',
      });
    } else if (nextParam && isSafeNextPath(nextParam)) {
      shownQueryNoticeRef.current = key;
      notify.toast({
        tone: 'warn',
        message: 'Masuk dulu untuk melanjutkan.',
      });
    }
  }, [callbackError, nextParam]);

  useEffect(() => {
    if (!hydrated || !user) return;
    if (user.role === 'admin') {
      router.replace('/admin/orders');
    } else if (isSafeNextPath(nextParam)) {
      router.replace(nextParam);
    } else {
      router.replace('/shop');
    }
  }, [hydrated, user, nextParam, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        const mapped = translateAuthError(error.message);
        if (mapped.field) {
          setFieldErrors({ [mapped.field]: mapped.text });
        } else {
          notify.toast({
            tone: 'err',
            title: 'Gagal masuk',
            message: mapped.text,
          });
        }
        return;
      }

      const profile = await refreshProfile();
      notify.toast({ tone: 'ok', message: 'Berhasil masuk.' });
      router.refresh();
      if (profile?.role === 'admin') {
        router.push('/admin/orders');
      } else if (isSafeNextPath(nextParam)) {
        router.push(nextParam);
      } else {
        router.push('/shop');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (resetSending) return;
    const targetEmail = resetEmail.trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      notify.toast({
        tone: 'err',
        title: 'Email tidak valid',
        message: 'Masukkan alamat email yang valid.',
      });
      return;
    }

    setResetSending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: `${window.location.origin}/auth/callback?type=recovery&next=/profile`,
      });
      if (error) {
        notify.toast({
          tone: 'err',
          title: 'Gagal mengirim tautan',
          message: translateAuthError(error.message).text,
        });
      } else {
        setShowReset(false);
        setResetEmail('');
        notify.modal({
          tone: 'ok',
          title: 'Tautan reset dikirim',
          message: `Jika ${targetEmail} terdaftar, periksa kotak masuk atau folder spam email Anda untuk mengatur ulang password.`,
          closeLabel: 'Mengerti',
        });
      }
    } finally {
      setResetSending(false);
    }
  }

  const registerHref = isSafeNextPath(nextParam)
    ? `/register?next=${encodeURIComponent(nextParam)}`
    : '/register';

  return (
    <AuthShell>
      <h1 className="m-0 mb-5 text-[1.75rem] tracking-[-0.02em]">Masuk</h1>

      <form onSubmit={handleSubmit} noValidate className="grid gap-4">
        <div className="grid gap-1.5">
          <label htmlFor="login-email" className="text-sm font-semibold text-ink">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="email@contoh.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.email ? 'true' : undefined}
            aria-describedby={fieldErrors.email ? 'login-email-err' : undefined}
            className="input-control"
            required
          />
          {fieldErrors.email && (
            <span id="login-email-err" className="text-[0.83rem] font-semibold text-danger">
              {fieldErrors.email}
            </span>
          )}
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="login-password" className="text-sm font-semibold text-ink">
              Password
            </label>
            <button
              type="button"
              onClick={() => {
                setShowReset((v) => !v);
              }}
              aria-expanded={showReset}
              className="inline-flex min-h-[44px] items-center px-1 -my-2 text-xs font-semibold text-brand underline underline-offset-3 hover:text-brand-hover"
            >
              Lupa password?
            </button>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder="Masukkan password"
            value={password}
            onChange={setPassword}
            hasError={Boolean(fieldErrors.password)}
            describedBy={fieldErrors.password ? 'login-password-err' : undefined}
          />
          {fieldErrors.password && (
            <span id="login-password-err" className="text-[0.83rem] font-semibold text-danger">
              {fieldErrors.password}
            </span>
          )}
        </div>

        <button type="submit" disabled={submitting} className="btn btn-primary w-full mt-1">
          {submitting ? 'Memproses...' : 'Masuk'}
        </button>
      </form>

      {showReset && (
        <form
          onSubmit={handleResetSubmit}
          noValidate
          className="mt-4 grid gap-3 rounded-xl border border-line bg-surface-2 p-4"
        >
          <label className="grid gap-1 text-xs font-semibold text-muted">
            <span>Email terdaftar</span>
            <input
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="email@contoh.com"
              className="input-control"
            />
          </label>
          <button type="submit" disabled={resetSending} className="btn btn-sm">
            {resetSending ? 'Mengirim...' : 'Kirim tautan reset'}
          </button>
        </form>
      )}

      <p className="mt-5 mb-0 text-center text-sm text-muted">
        Belum punya akun?{' '}
        <Link href={registerHref} className="font-semibold text-brand underline underline-offset-3">
          Daftar
        </Link>
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center bg-bg p-6">
          <LoadingNotice message="Memuat..." />
        </div>
      }
    >
      <LoginPageInner />
    </Suspense>
  );
}
