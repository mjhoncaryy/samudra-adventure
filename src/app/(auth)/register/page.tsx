'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthShell, PasswordInput } from '@/components/auth/AuthShell';
import { useAuth } from '@/components/providers/AuthProvider';
import { LoadingNotice, Notice } from '@/components/ui/Notice';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { translateAuthError } from '@/lib/supabase/queries';
import { isSafeNextPath, registerSchema } from '@/lib/validation/schemas';

function RegisterPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user, hydrated, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    phone?: string;
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Daftar akun | Samudra Adventure';
  }, []);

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
    setFormError(null);
    setConfirmationEmail(null);

    const parsed = registerSchema.safeParse({ fullName, phone, email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        fullName: flat.fullName?.[0],
        phone: flat.phone?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      const nextSafe = isSafeNextPath(nextParam) ? nextParam : '/shop';
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
            phone: parsed.data.phone,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextSafe)}`,
        },
      });

      if (error) {
        const mapped = translateAuthError(error.message);
        if (mapped.field) {
          setFieldErrors({ [mapped.field]: mapped.text });
        } else {
          setFormError(mapped.text);
        }
        return;
      }

      // Supabase returns empty identities when email already exists with confirmation enabled.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setFieldErrors({ email: 'Email ini sudah terdaftar. Silakan masuk.' });
        return;
      }

      if (data.session) {
        await refreshProfile();
        router.refresh();
        router.push(nextSafe);
        return;
      }

      setConfirmationEmail(parsed.data.email);
    } finally {
      setSubmitting(false);
    }
  }

  const loginHref = isSafeNextPath(nextParam)
    ? `/login?next=${encodeURIComponent(nextParam)}`
    : '/login';

  return (
    <AuthShell>
      <h1 className="m-0 mb-5 text-[1.75rem] tracking-[-0.02em]">Daftar</h1>

      {confirmationEmail && (
        <Notice tone="ok" className="mb-4">
          <p className="m-0 font-semibold">Periksa email Anda</p>
          <p className="mt-1 mb-0 text-xs text-muted">
            Tautan verifikasi dikirim ke <strong className="text-ink">{confirmationEmail}</strong>.
          </p>
        </Notice>
      )}

      {formError && (
        <Notice tone="err" className="mb-4">
          <p className="m-0">{formError}</p>
        </Notice>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid gap-4">
        <div className="grid gap-1.5">
          <label htmlFor="reg-name" className="text-sm font-semibold text-ink">
            Nama lengkap
          </label>
          <input
            id="reg-name"
            type="text"
            autoComplete="name"
            placeholder="Nama Anda"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={fieldErrors.fullName ? 'true' : undefined}
            aria-describedby={fieldErrors.fullName ? 'reg-name-err' : undefined}
            className="input-control"
            required
          />
          {fieldErrors.fullName && (
            <span id="reg-name-err" className="text-[0.83rem] font-semibold text-danger">
              {fieldErrors.fullName}
            </span>
          )}
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="reg-phone" className="text-sm font-semibold text-ink">
            Nomor HP
          </label>
          <input
            id="reg-phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="08xxxxxxxxxx"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={fieldErrors.phone ? 'true' : undefined}
            aria-describedby={fieldErrors.phone ? 'reg-phone-err' : undefined}
            className="input-control num"
            required
          />
          {fieldErrors.phone && (
            <span id="reg-phone-err" className="text-[0.83rem] font-semibold text-danger">
              {fieldErrors.phone}
            </span>
          )}
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="reg-email" className="text-sm font-semibold text-ink">
            Email
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="email@contoh.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.email ? 'true' : undefined}
            aria-describedby={fieldErrors.email ? 'reg-email-err' : undefined}
            className="input-control"
            required
          />
          {fieldErrors.email && (
            <span id="reg-email-err" className="text-[0.83rem] font-semibold text-danger">
              {fieldErrors.email}
            </span>
          )}
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="reg-password" className="text-sm font-semibold text-ink">
            Password
          </label>
          <PasswordInput
            id="reg-password"
            autoComplete="new-password"
            placeholder="Minimal 8 karakter"
            value={password}
            onChange={setPassword}
            hasError={Boolean(fieldErrors.password)}
            describedBy={fieldErrors.password ? 'reg-pw-err' : undefined}
          />
          {fieldErrors.password && (
            <span id="reg-pw-err" className="text-[0.83rem] font-semibold text-danger">
              {fieldErrors.password}
            </span>
          )}
        </div>

        <button type="submit" disabled={submitting} className="btn btn-primary w-full mt-1">
          {submitting ? 'Membuat akun...' : 'Buat akun'}
        </button>
      </form>

      <p className="mt-5 mb-0 text-center text-sm text-muted">
        Sudah punya akun?{' '}
        <Link href={loginHref} className="font-semibold text-brand underline underline-offset-3">
          Masuk
        </Link>
      </p>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center bg-bg p-6">
          <LoadingNotice message="Memuat..." />
        </div>
      }
    >
      <RegisterPageInner />
    </Suspense>
  );
}
