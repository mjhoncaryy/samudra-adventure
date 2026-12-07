'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import BlurText from '@/components/reactbits/BlurText';
import VariableProximity from '@/components/reactbits/VariableProximity';
import Magnet from '@/components/reactbits/Magnet';
import CountUp from '@/components/reactbits/CountUp';
import Antigravity from '@/components/reactbits/Antigravity';
import { STORE_CONFIG } from '@/lib/config/store';
import { RENTAL_CONFIG } from '@/lib/rental/config';

interface LandingHeroProps {
  productCount: number;
}

const LIGHT_PARTICLE_COLORS = ['#ffffff', '#cde5ff', '#7eb9f6'];
const DARK_PARTICLE_COLORS = ['#fff4d6', '#f0c378', '#d9a44e'];

function detectDarkMode(): boolean {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'dark') return true;
  if (explicit === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function LandingHero({ productCount }: LandingHeroProps) {
  const heroRef = useRef<HTMLDivElement>(null);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const syncTheme = () => setIsDark(detectDarkMode());
    syncTheme();

    const mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', syncTheme);
    return () => {
      mo.disconnect();
      mq.removeEventListener('change', syncTheme);
    };
  }, []);

  const headingHoverColor = isDark ? '#f7d694' : '#cde5ff';
  const particleColors = isDark ? DARK_PARTICLE_COLORS : LIGHT_PARTICLE_COLORS;

  return (
    <section aria-labelledby="hero-title" className="pb-6">
      <div className="wrap pt-4 sm:pt-6">
        <div
          ref={heroRef}
          className="relative isolate flex min-h-[clamp(480px,73dvh,670px)] w-full flex-col items-center justify-center overflow-hidden rounded-[22px] sm:rounded-[28px] border border-line bg-panel-scrim px-5 py-16 text-center text-white sm:px-10 md:py-24"
        >
          {/* Real editorial nature hero photograph (CC0 mountain slopes & misty pine forest, R-40) */}
          <Image
            src="/img/hero-nature.jpg"
            alt="Lereng pegunungan batu berkabut dengan hutan pinus alami di dataran tinggi"
            fill
            priority
            fetchPriority="high"
            sizes="(max-width: 1200px) 100vw, 1200px"
            className="object-cover object-[50%_58%]"
          />

          {/* Theme-adaptive high-contrast gradient scrim for crisp WCAG AA/AAA centered text (R-25) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{
              background:
                'linear-gradient(180deg, rgba(var(--panel-scrim-rgb), 0.72) 0%, rgba(var(--panel-scrim-rgb), 0.74) 50%, rgba(var(--panel-scrim-rgb), 0.88) 100%)',
            }}
          />

          {/* Official React Bits Antigravity particle field, spaced out for an airy natural look */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3]">
            <Antigravity
              count={320}
              magnetRadius={11}
              ringRadius={8.5}
              fieldStrength={3}
              waveSpeed={0.35}
              waveAmplitude={0.9}
              waveCount={3}
              particleSize={0.95}
              lerpSpeed={0.07}
              particleShape="sphere"
              colors={particleColors}
              colorMode="conic"
              colorSpeed={0.04}
              ambient={0.35}
              depthFactor={0.85}
              pulseSpeed={2.2}
              autoAnimate
              interactive
              clickBurst
              opacity={0.82}
            />
          </div>

          {/* Static subtle inner hairline frame (no hover glow) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[4] rounded-[inherit]"
            style={{
              boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.12)',
            }}
          />

          {/* Centered editorial typography */}
          <div className="relative z-10 mx-auto flex max-w-[780px] flex-col items-center">
            <div className="mb-4 text-sm sm:text-base font-medium text-panel-kicker">
              <BlurText
                text={`${STORE_CONFIG.brandName} · ${STORE_CONFIG.tagline}`}
                animateBy="words"
                direction="top"
                delay={65}
                blur={6}
                distance={14}
                trigger="load"
                focusOnHover
                className="justify-center tracking-[0.04em]"
              />
            </div>

            <h1
              id="hero-title"
              className="m-0 max-w-[14ch] font-head text-white text-[clamp(2.2rem,5vw+0.85rem,4.6rem)] leading-[1.12] tracking-[-0.025em] [text-shadow:0_4px_28px_rgba(0,0,0,0.42)]"
            >
              <VariableProximity
                label="Sewa Alat Kemping di Bandung"
                containerRef={heroRef}
                fromFontVariationSettings="'wght' 520, 'opsz' 18"
                toFontVariationSettings="'wght' 800, 'opsz' 96"
                fromColor="#ffffff"
                toColor={headingHoverColor}
                radius={170}
                falloff="gaussian"
                smoothing={0.22}
                scale={1.04}
                lift={0.07}
                className="font-head"
              />
            </h1>

            <p className="mt-5 mb-0 max-w-[54ch] text-[clamp(0.98rem,0.92rem+0.35vw,1.16rem)] leading-relaxed text-panel-sub">
              Tenda, carrier, alat masak, penerangan, hingga perlengkapan hiking dengan tarif per malam dari Basecamp Pasir Koja. Ambil di basecamp atau kami antar.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Magnet padding={44} magnetStrength={4} maxOffset={10} scale={1.02}>
                <Link href="/shop" className="btn btn-primary btn-lg border-0 shadow-sm">
                  Lihat Katalog
                </Link>
              </Magnet>
              <a href="#aturan" className="btn btn-hero-ghost btn-lg">
                Baca aturan sewa
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Floating solid facts bar bridging the dark hero into the page canvas (real PRD numbers, R-17) */}
      <div className="wrap relative z-20 -mt-7 sm:-mt-9">
        <dl
          className="m-0 mx-auto grid max-w-[980px] grid-cols-2 lg:grid-cols-4 rounded-2xl border border-line bg-surface divide-y lg:divide-y-0 lg:divide-x divide-line overflow-hidden"
          style={{ boxShadow: 'var(--shadow)' }}
        >
          <div className="px-4 py-4 sm:px-6 sm:py-5 text-center border-r border-line lg:border-r-0">
            <dt className="text-xs font-semibold text-muted">Pilihan barang</dt>
            <dd className="m-0 mt-1 font-head text-xl sm:text-2xl font-bold text-ink num">
              <CountUp from={12} to={productCount} duration={1.1} trigger="load" /> jenis
            </dd>
          </div>
          <div className="px-4 py-4 sm:px-6 sm:py-5 text-center">
            <dt className="text-xs font-semibold text-muted">Tarif sewa mulai</dt>
            <dd className="m-0 mt-1 font-head text-xl sm:text-2xl font-bold text-brand num">
              Rp <CountUp from={1000} to={3000} separator="." duration={1.1} trigger="load" />
              <span className="font-body text-xs font-medium text-muted"> / malam</span>
            </dd>
          </div>
          <div className="px-4 py-4 sm:px-6 sm:py-5 text-center border-r border-line lg:border-r-0">
            <dt className="text-xs font-semibold text-muted">Jam operasional</dt>
            <dd className="m-0 mt-1 font-head text-xl sm:text-2xl font-bold text-ink num">
              06.00 - 20.00
            </dd>
          </div>
          <div className="px-4 py-4 sm:px-6 sm:py-5 text-center">
            <dt className="text-xs font-semibold text-muted">Jarak antar maks.</dt>
            <dd className="m-0 mt-1 font-head text-xl sm:text-2xl font-bold text-ink num">
              <CountUp from={5} to={RENTAL_CONFIG.maxKm} duration={1.1} trigger="load" /> km
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
