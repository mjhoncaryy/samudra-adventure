import Link from 'next/link';
import { RENTAL_CONFIG } from '@/lib/rental/config';

interface LandingHeroProps {
  productCount: number;
}

export function LandingHero({ productCount }: LandingHeroProps) {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate flex items-start overflow-hidden border-b border-line bg-bg min-h-[calc(100dvh-64px)] md:min-h-[calc(100dvh-72px)] lg:items-center"
    >
      {/* Subtle organic top-right tint preserving quiet brand character without visual clutter (R-07) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 760 760"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -top-24 right-0 -z-10 hidden h-[86%] w-[44%] text-brand-tint lg:block"
      >
        <path
          d="M250 0H760V640C635 670 505 640 400 570C285 495 170 430 115 320C60 210 110 85 250 0Z"
          fill="currentColor"
        />
      </svg>

      <div className="wrap w-full pt-12 pb-12 sm:py-16 lg:py-20">
        <div className="max-w-[760px]">
          <p className="m-0 mb-5 sm:mb-4 text-sm font-bold text-brand">
            Pasir Koja, Bandung
          </p>

          <h1
            id="hero-title"
            className="m-0 max-w-[14ch] font-head text-ink text-[clamp(2.5rem,4.6vw+0.9rem,4.9rem)] font-bold leading-[1.16] sm:leading-[1.08] tracking-[-0.03em]"
          >
            Sewa alat{' '}
            <span className="relative inline-block">
              kemping
              <svg
                aria-hidden="true"
                viewBox="0 0 220 14"
                fill="none"
                preserveAspectRatio="none"
                className="pointer-events-none absolute -bottom-1 left-0 h-[9px] w-full text-brand/75"
              >
                <path
                  d="M3 9.5C58 3.5 152 2.5 217 8.5"
                  stroke="currentColor"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </span>{' '}
            di Bandung
          </h1>

          <p className="mt-8 sm:mt-6 mb-0 text-[clamp(0.98rem,0.94rem+0.3vw,1.14rem)] leading-[1.85] sm:leading-relaxed text-muted">
            Tenda, carrier, dan perlengkapan gunung
            <br />
            Mulai Rp 3.000 per malam.
            <br />
            Ambil di basecamp atau kami antar.
          </p>

          <div className="mt-12 sm:mt-10 flex flex-wrap items-center gap-2.5 sm:gap-3.5">
            <Link
              href="/shop"
              className="btn btn-primary !min-h-[44px] !px-4 !py-2 !text-sm !rounded-[10px] sm:!min-h-[50px] sm:!px-[26px] sm:!py-[13px] sm:!text-base sm:!rounded-[12px]"
            >
              Lihat Katalog
            </Link>
            <a
              href="#aturan"
              className="btn !min-h-[44px] !px-4 !py-2 !text-sm !rounded-[10px] sm:!min-h-[50px] sm:!px-[26px] sm:!py-[13px] sm:!text-base sm:!rounded-[12px]"
            >
              Aturan sewa
            </a>
          </div>

          <dl className="m-0 mt-15 sm:mt-14 grid max-w-[640px] grid-cols-2 gap-x-6 gap-y-6 sm:gap-y-4 border-t border-line pt-7 sm:pt-6 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted">Katalog</dt>
              <dd className="m-0 mt-1 sm:mt-0.5 font-head text-base font-bold text-ink num">
                {productCount} barang
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Tarif mulai</dt>
              <dd className="m-0 mt-1 sm:mt-0.5 font-head text-base font-bold text-brand num">
                Rp 3.000<span className="font-body text-xs font-normal text-muted">/mlm</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Buka harian</dt>
              <dd className="m-0 mt-1 sm:mt-0.5 font-head text-base font-bold text-ink num">
                06.00 - 20.00
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Jarak antar</dt>
              <dd className="m-0 mt-1 sm:mt-0.5 font-head text-base font-bold text-ink num">
                Maks. {RENTAL_CONFIG.maxKm} km
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
