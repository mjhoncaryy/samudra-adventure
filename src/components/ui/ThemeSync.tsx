'use client';

import { useEffect } from 'react';
import { useThemeStore } from '@/stores/theme';

export function ThemeSync() {
  const theme = useThemeStore((s) => s.theme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light' || theme === 'dark') {
      root.dataset.theme = theme;
    } else {
      delete root.dataset.theme;
    }
  }, [theme]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === 'sa-theme-v1') {
        void useThemeStore.persist.rehydrate();
      }
    }
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return null;
}

export function ThemeToggle() {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const hydrated = useThemeStore((s) => s.hydrated);

  const label = !hydrated
    ? 'Tema'
    : theme === 'dark'
      ? 'Tema: Gelap'
      : theme === 'light'
        ? 'Tema: Terang'
        : 'Tema: Otomatis';

  function cycleTheme() {
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (theme === 'system') {
      setTheme(prefersDark ? 'light' : 'dark');
    } else if (theme === 'dark') {
      setTheme('light');
    } else {
      setTheme('dark');
    }
  }

  return (
    <button
      type="button"
      onClick={cycleTheme}
      className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-line-strong hover:bg-surface-2 whitespace-nowrap shrink-0"
      aria-label={`Ubah tampilan warna. Saat ini ${label}.`}
      title={label}
    >
      {hydrated && theme === 'dark' ? 'Terang' : hydrated && theme === 'light' ? 'Gelap' : 'Tema'}
    </button>
  );
}
