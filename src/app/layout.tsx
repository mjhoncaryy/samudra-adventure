import type { Metadata } from 'next';
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ThemeSync } from '@/components/ui/ThemeSync';
import { SmoothScroll } from '@/components/ui/SmoothScroll';
import { NotifyHost } from '@/components/ui/NotifyHost';
import { AuthProvider } from '@/components/providers/AuthProvider';

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ['latin'],
  axes: ['opsz'],
  variable: '--font-bricolage',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Samudra Adventure: sewa alat kemping di Pasir Koja, Bandung',
    template: '%s | Samudra Adventure',
  },
  description:
    'Sewa tenda, carrier, alat masak, dan perlengkapan kemping per malam dari Basecamp Pasir Koja, Bandung. Ambil di basecamp atau diantar.',
  icons: {
    icon: '/img/favicon.png',
  },
};

const themeInitScript = `
(function(){
  try {
    var raw = localStorage.getItem('sa-theme-v1') || localStorage.getItem('sa-demo-v2');
    if (!raw) return;
    var parsed = JSON.parse(raw);
    var theme = parsed && parsed.state && parsed.state.theme;
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.dataset.theme = theme;
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${bricolageGrotesque.variable} ${plusJakartaSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen flex flex-col bg-bg text-ink selection:bg-brand-tint selection:text-brand">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2.5 focus:font-semibold focus:text-ink focus:shadow-md"
        >
          Langsung ke isi
        </a>
        <AuthProvider>
          <ThemeSync />
          <SmoothScroll />
          <NotifyHost />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
