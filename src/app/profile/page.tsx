'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { PasswordInput } from '@/components/auth/AuthShell';
import { useAuth } from '@/components/providers/AuthProvider';
import { LoadingNotice } from '@/components/ui/Notice';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { SiteHeader } from '@/components/ui/SiteHeader';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { translateAuthError } from '@/lib/supabase/queries';
import {
  changePasswordSchema,
  normalizePhone,
  profileSchema,
} from '@/lib/validation/schemas';
import { notify } from '@/stores/notify';

function ProfilePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isRecovery = searchParams.get('recovery') === '1';

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user, hydrated, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErrors, setProfileErrors] = useState<{ fullName?: string; phone?: string }>({});

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  useEffect(() => {
    document.title = 'Profil akun | Samudra Adventure';
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace('/login?next=%2Fprofile');
    }
  }, [hydrated, user, router]);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setPhone(user.phone);
  }, [user]);

  const isProfileDirty = Boolean(
    user &&
      (fullName.trim() !== user.fullName ||
        normalizePhone(phone) !== normalizePhone(user.phone)),
  );

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || savingProfile) return;
    setProfileErrors({});

    const parsed = profileSchema.safeParse({ fullName, phone });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setProfileErrors({
        fullName: flat.fullName?.[0],
        phone: flat.phone?.[0],
      });
      return;
    }

    setSavingProfile(true);
    try {
      // Only full_name and phone are updated; email and role stay immutable client-side and in RLS grants.
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: parsed.data.fullName,
          phone: parsed.data.phone,
        })
        .eq('id', user.id);

      if (error) {
        notify.toast({
          tone: 'err',
          title: 'Gagal menyimpan profil',
          message: error.message || 'Perubahan profil belum tersimpan. Coba lagi.',
        });
        return;
      }

      // Keep auth user metadata aligned as best-effort without overwriting DB source of truth.
      await supabase.auth.updateUser({
        data: {
          full_name: parsed.data.fullName,
          phone: parsed.data.phone,
        },
      });

      await refreshProfile();
      notify.toast({ tone: 'ok', message: 'Profil berhasil diperbarui.' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || savingPassword) return;
    setPasswordErrors({});

    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
      requireCurrent: !isRecovery,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setPasswordErrors({
        currentPassword: flat.currentPassword?.[0],
        newPassword: flat.newPassword?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setSavingPassword(true);
    try {
      if (!isRecovery) {
        const { error: verifyError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: parsed.data.currentPassword ?? '',
        });
        if (verifyError) {
          const lower = verifyError.message.toLowerCase();
          if (lower.includes('invalid login credentials')) {
            setPasswordErrors({ currentPassword: 'Password saat ini salah.' });
            notify.toast({
              tone: 'err',
              title: 'Verifikasi gagal',
              message: 'Password saat ini yang Anda masukkan salah.',
            });
          } else {
            notify.toast({
              tone: 'err',
              title: 'Gagal verifikasi password',
              message: translateAuthError(verifyError.message).text,
            });
          }
          return;
        }
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: parsed.data.newPassword,
      });

      if (updateError) {
        const mapped = translateAuthError(updateError.message);
        if (mapped.field === 'password') {
          setPasswordErrors({ newPassword: mapped.text });
        }
        notify.toast({
          tone: 'err',
          title: 'Gagal mengubah password',
          message: mapped.text,
        });
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      if (isRecovery) {
        router.replace('/profile', { scroll: false });
      }
      notify.modal({
        tone: 'ok',
        title: 'Password berhasil diubah',
        message: 'Gunakan password baru Anda saat masuk kembali nanti.',
        closeLabel: 'Mengerti',
      });
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap flex-1 py-8 pb-16">
        {!hydrated || !user ? (
          <LoadingNotice message="Memuat profil akun..." />
        ) : (
          <div className="mx-auto grid max-w-[560px] gap-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h1 className="m-0 text-[clamp(1.8rem,1.35rem+1.6vw,2.4rem)] tracking-[-0.02em]">
                  Profil akun
                </h1>
                <p className="mt-1 mb-0 text-sm text-muted">
                  {user.role === 'admin' ? 'Akun admin' : 'Akun pelanggan'}
                </p>
              </div>
              <Link
                href={user.role === 'admin' ? '/admin/orders' : '/shop'}
                className="inline-flex min-h-[44px] items-center text-sm font-semibold text-brand underline underline-offset-3 hover:text-brand-hover"
              >
                {user.role === 'admin' ? 'Ke pesanan masuk' : 'Kembali ke katalog'}
              </Link>
            </div>

            <section
              aria-labelledby="profile-info-title"
              className="rounded-2xl border border-line bg-surface p-5 sm:p-7"
            >
              <h2 id="profile-info-title" className="m-0 mb-5 text-xl">
                Informasi profil
              </h2>
              <form onSubmit={handleProfileSubmit} noValidate className="grid gap-4">
                <div className="grid gap-1.5">
                  <label htmlFor="profile-email" className="text-sm font-semibold text-ink">
                    Email
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={user.email}
                    disabled
                    readOnly
                    aria-describedby="profile-email-hint"
                    className="input-control !bg-surface-2 !text-muted"
                  />
                  <span id="profile-email-hint" className="text-xs text-muted">
                    Email tidak dapat diubah.
                  </span>
                </div>

                <div className="grid gap-1.5">
                  <label htmlFor="profile-name" className="text-sm font-semibold text-ink">
                    Nama lengkap
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    aria-invalid={profileErrors.fullName ? 'true' : undefined}
                    aria-describedby={profileErrors.fullName ? 'profile-name-err' : undefined}
                    className="input-control"
                    required
                  />
                  {profileErrors.fullName && (
                    <span id="profile-name-err" className="text-[0.83rem] font-semibold text-danger">
                      {profileErrors.fullName}
                    </span>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <label htmlFor="profile-phone" className="text-sm font-semibold text-ink">
                    Nomor HP
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="08xxxxxxxxxx"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    aria-invalid={profileErrors.phone ? 'true' : undefined}
                    aria-describedby={profileErrors.phone ? 'profile-phone-err' : undefined}
                    className="input-control num"
                    required
                  />
                  {profileErrors.phone && (
                    <span id="profile-phone-err" className="text-[0.83rem] font-semibold text-danger">
                      {profileErrors.phone}
                    </span>
                  )}
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={savingProfile || !isProfileDirty}
                    className="btn btn-primary w-full sm:w-auto"
                  >
                    {savingProfile ? 'Menyimpan...' : 'Simpan perubahan'}
                  </button>
                </div>
              </form>
            </section>

            <section
              aria-labelledby="profile-password-title"
              className="rounded-2xl border border-line bg-surface p-5 sm:p-7"
            >
              <h2 id="profile-password-title" className="m-0 text-xl">
                Ubah password
              </h2>
              {isRecovery && (
                <p className="mt-1.5 mb-0 text-sm text-muted">
                  Tautan pemulihan terverifikasi. Masukkan password baru untuk akun Anda.
                </p>
              )}
              <form onSubmit={handlePasswordSubmit} noValidate className="mt-5 grid gap-4">
                {!isRecovery && (
                  <div className="grid gap-1.5">
                    <label htmlFor="current-password" className="text-sm font-semibold text-ink">
                      Password saat ini
                    </label>
                    <PasswordInput
                      id="current-password"
                      autoComplete="current-password"
                      placeholder="Masukkan password saat ini"
                      value={currentPassword}
                      onChange={setCurrentPassword}
                      hasError={Boolean(passwordErrors.currentPassword)}
                      describedBy={passwordErrors.currentPassword ? 'current-pw-err' : undefined}
                    />
                    {passwordErrors.currentPassword && (
                      <span id="current-pw-err" className="text-[0.83rem] font-semibold text-danger">
                        {passwordErrors.currentPassword}
                      </span>
                    )}
                  </div>
                )}

                <div className="grid gap-1.5">
                  <label htmlFor="new-password" className="text-sm font-semibold text-ink">
                    Password baru
                  </label>
                  <PasswordInput
                    id="new-password"
                    autoComplete="new-password"
                    placeholder="Minimal 8 karakter"
                    value={newPassword}
                    onChange={setNewPassword}
                    hasError={Boolean(passwordErrors.newPassword)}
                    describedBy={passwordErrors.newPassword ? 'new-pw-err' : undefined}
                  />
                  {passwordErrors.newPassword && (
                    <span id="new-pw-err" className="text-[0.83rem] font-semibold text-danger">
                      {passwordErrors.newPassword}
                    </span>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <label htmlFor="confirm-password" className="text-sm font-semibold text-ink">
                    Konfirmasi password baru
                  </label>
                  <PasswordInput
                    id="confirm-password"
                    autoComplete="new-password"
                    placeholder="Ulangi password baru"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    hasError={Boolean(passwordErrors.confirmPassword)}
                    describedBy={passwordErrors.confirmPassword ? 'confirm-pw-err' : undefined}
                  />
                  {passwordErrors.confirmPassword && (
                    <span id="confirm-pw-err" className="text-[0.83rem] font-semibold text-danger">
                      {passwordErrors.confirmPassword}
                    </span>
                  )}
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="btn w-full sm:w-auto"
                  >
                    {savingPassword ? 'Memperbarui...' : 'Ubah password'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader />
          <main id="main" className="wrap flex-1 py-8">
            <LoadingNotice message="Memuat profil akun..." />
          </main>
          <SiteFooter />
        </>
      }
    >
      <ProfilePageInner />
    </Suspense>
  );
}
