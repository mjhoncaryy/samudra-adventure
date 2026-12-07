import Link from 'next/link';
import Image from 'next/image';
import { BASECAMP_PASIR_KOJA, STORE_CONFIG } from '@/lib/config/store';

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-surface-2 pt-14 pb-8 text-ink">
      <div className="wrap grid gap-8 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Image
            src="/img/logo-navy.png"
            alt={STORE_CONFIG.brandName}
            width={505}
            height={98}
            className="brand-img w-[176px] h-auto"
          />
          <p className="mt-4 mb-2 max-w-[38ch] text-sm text-muted leading-relaxed">
            Penyewaan alat kemping dan outdoor per malam dari {BASECAMP_PASIR_KOJA.address}.
          </p>
          <p className="m-0 text-xs font-semibold text-brand">{STORE_CONFIG.tagline}</p>
        </div>

        <div>
          <h2 className="font-head text-base font-bold mb-2">Kontak Basecamp</h2>
          <ul className="m-0 p-0 list-none grid text-sm text-muted">
            <li>
              <a
                href={STORE_CONFIG.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center text-ink underline underline-offset-4 decoration-line-strong hover:text-brand hover:decoration-brand"
              >
                WhatsApp {STORE_CONFIG.phoneDisplay}
                <span className="sr-only"> (membuka tab baru)</span>
              </a>
            </li>
            <li>
              <a
                href={STORE_CONFIG.telUrl}
                className="inline-flex min-h-[44px] items-center text-ink underline underline-offset-4 decoration-line-strong hover:text-brand hover:decoration-brand"
              >
                Telepon {STORE_CONFIG.phoneDisplay}
              </a>
            </li>
            <li className="py-2 text-muted">Buka setiap hari, {STORE_CONFIG.hoursLabel}</li>
          </ul>
        </div>

        <div>
          <h2 className="font-head text-base font-bold mb-2">Navigasi</h2>
          <ul className="m-0 p-0 list-none grid text-sm text-muted">
            <li>
              <Link
                href="/shop"
                className="inline-flex min-h-[44px] items-center text-ink underline underline-offset-4 decoration-line-strong hover:text-brand hover:decoration-brand"
              >
                Katalog barang
              </Link>
            </li>
            <li>
              <Link
                href="/#aturan"
                className="inline-flex min-h-[44px] items-center text-ink underline underline-offset-4 decoration-line-strong hover:text-brand hover:decoration-brand"
              >
                Aturan sewa
              </Link>
            </li>
            <li>
              <Link
                href="/#lokasi"
                className="inline-flex min-h-[44px] items-center text-ink underline underline-offset-4 decoration-line-strong hover:text-brand hover:decoration-brand"
              >
                Lokasi basecamp
              </Link>
            </li>
          </ul>
        </div>

        <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5 text-[0.83rem] text-muted">
          <p className="m-0">&copy; 2026 {STORE_CONFIG.brandName}. Basecamp Pasir Koja, Bandung.</p>
          <p className="m-0">Ambil sendiri atau diantar hingga 25 km.</p>
        </div>
      </div>
    </footer>
  );
}
