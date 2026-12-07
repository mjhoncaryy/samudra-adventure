'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { Category } from '@/types/domain';
import AnimatedContent from '@/components/reactbits/AnimatedContent';
import GlareHover from '@/components/reactbits/GlareHover';
import SpotlightCard from '@/components/reactbits/SpotlightCard';
import Magnet from '@/components/reactbits/Magnet';
import { BASECAMP_PASIR_KOJA, RENTAL_RULES, STORE_CONFIG } from '@/lib/config/store';
import { RENTAL_CONFIG } from '@/lib/rental/config';
import { formatRupiah } from '@/lib/rental/pricing';

interface LandingSectionsProps {
  categories: Category[];
  productCount: number;
}

const STEPS = [
  {
    num: '01',
    title: 'Daftar dan masuk',
    body: 'Akun dipakai untuk menyimpan pesanan, kontak, dan riwayat sewa Anda.',
  },
  {
    num: '02',
    title: 'Pilih tanggal',
    body: 'Tentukan tanggal serta jam ambil dan kembali. Sisa stok tampil sesuai jadwal.',
  },
  {
    num: '03',
    title: 'Isi keranjang',
    body: 'Pilih barang, varian ukuran atau model, dan jumlah. Sewa dihitung per malam.',
  },
  {
    num: '04',
    title: 'Ambil atau diantar',
    body: 'Ambil sendiri di basecamp tanpa ongkir, atau minta antar dengan peta pin.',
  },
  {
    num: '05',
    title: 'Bayar DP atau lunas',
    body: 'Tersedia pilihan DP 50% atau lunas. Pesanan langsung tercatat saat dibayar.',
  },
] as const;

const spotlightSurfaceStyle = {
  '--spotlight-card-surface': 'var(--surface)',
  '--spotlight-card-border': 'var(--line)',
  '--spotlight-card-shadow': 'none',
} as CSSProperties;

export function LandingSections({ categories, productCount }: LandingSectionsProps) {
  const [leadCategory, ...otherCategories] = categories;

  return (
    <>
      {/* 2. Categories: asymmetric showcase with GlareHover on featured Tenda tile */}
      <section className="py-14 md:py-22" aria-labelledby="cat-title">
        <div className="wrap">
          <AnimatedContent distance={22} duration={0.6} threshold={0.15}>
            <div className="mb-9 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-[56ch]">
                <p className="kicker m-0 mb-1.5">Katalog perlengkapan</p>
                <h2 id="cat-title" className="m-0 text-[clamp(1.75rem,1.3rem+1.6vw,2.6rem)]">
                  Apa yang bisa disewa
                </h2>
                <p className="mt-2 mb-0 text-muted">
                  {productCount} jenis barang dalam enam kategori. Harga di bawah adalah tarif termurah tiap kategori per malam.
                </p>
              </div>
              <Link href="/shop" className="btn self-start sm:self-auto shrink-0">
                Buka semua kategori
              </Link>
            </div>
          </AnimatedContent>

          <div className="grid gap-5 lg:grid-cols-[1.1fr_1.9fr]">
            {/* Featured category tile: GlareHover cursor light sweep */}
            <AnimatedContent distance={28} duration={0.65} threshold={0.12}>
              <GlareHover
                width="100%"
                height="100%"
                borderRadius="20px"
                borderColor="var(--line)"
                glareColor="var(--hero-accent)"
                glareOpacity={0.34}
                glareAngle={-38}
                glareSize={34}
                transitionDuration={700}
                className="!grid !place-items-stretch w-full h-full min-h-[300px] lg:min-h-[360px]"
              >
                <Link
                  href={`/shop?category=${leadCategory.slug}`}
                  className="group relative flex h-full w-full flex-col justify-end overflow-hidden rounded-[20px] bg-panel-scrim text-white no-underline"
                >
                  <Image
                    src={leadCategory.imagePath}
                    alt=""
                    fill
                    sizes="(max-width: 1024px) 100vw, 38vw"
                    className="object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(var(--panel-scrim-rgb), 0.12) 0%, rgba(var(--panel-scrim-rgb), 0.5) 55%, rgba(var(--panel-scrim-rgb), 0.88) 100%)',
                    }}
                  />
                  <span className="relative z-10 grid gap-1.5 p-6">
                    <span className="text-xs font-semibold text-panel-kicker num">
                      Mulai {formatRupiah(leadCategory.minPrice)} / malam
                    </span>
                    <strong className="font-head text-3xl font-bold text-white">
                      {leadCategory.name}
                    </strong>
                    <span className="text-sm text-panel-sub max-w-[34ch]">
                      {leadCategory.summary}
                    </span>
                  </span>
                </Link>
              </GlareHover>
            </AnimatedContent>

            {/* 5 supporting category cards with staggered scroll reveal */}
            <AnimatedContent
              distance={26}
              duration={0.55}
              stagger={0.07}
              threshold={0.12}
              className="grid gap-3.5 sm:grid-cols-2 sm:gap-4 content-start"
            >
              {otherCategories.map((cat, idx) => (
                <Link
                  key={cat.slug}
                  href={`/shop?category=${cat.slug}`}
                  className={`card-interactive group grid grid-cols-[88px_1fr] items-center gap-4 rounded-2xl border border-line bg-surface p-3.5 text-ink no-underline ${
                    idx === otherCategories.length - 1 ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div className="h-[88px] w-[88px] overflow-hidden rounded-xl bg-surface-2">
                    <Image
                      src={cat.imagePath}
                      alt=""
                      width={560}
                      height={560}
                      sizes="88px"
                      className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-108"
                    />
                  </div>
                  <span className="min-w-0">
                    <strong className="block font-head text-[1.12rem] font-bold group-hover:text-brand">
                      {cat.name}
                    </strong>
                    <span className="mt-0.5 block text-sm text-muted leading-snug">
                      {cat.summary}
                    </span>
                    <span className="mt-1.5 inline-block text-xs font-semibold text-brand num">
                      Mulai {formatRupiah(cat.minPrice)} / malam
                    </span>
                  </span>
                </Link>
              ))}
            </AnimatedContent>
          </div>
        </div>
      </section>

      {/* 3. Real 5-step rental workflow on cool mist surface */}
      <section className="border-y border-line bg-surface-2 py-14 md:py-22" aria-labelledby="flow-title">
        <div className="wrap">
          <AnimatedContent distance={22} duration={0.6} threshold={0.15}>
            <div className="mb-10 max-w-[54ch]">
              <p className="kicker m-0 mb-1.5">Alur pemesanan</p>
              <h2 id="flow-title" className="m-0 text-[clamp(1.75rem,1.3rem+1.6vw,2.6rem)]">
                Lima langkah dari pilih sampai berangkat
              </h2>
            </div>
          </AnimatedContent>

          <AnimatedContent
            distance={24}
            duration={0.55}
            stagger={0.08}
            threshold={0.12}
            className="grid gap-0 min-[960px]:grid-cols-5 min-[960px]:gap-5"
          >
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="route-connector group flex gap-4 pb-7 min-[960px]:flex-col min-[960px]:gap-4 min-[960px]:pb-0"
              >
                <span
                  aria-hidden="true"
                  className="relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border-[1.5px] border-brand bg-surface font-head text-sm font-bold text-brand num motion-safe:transition-colors motion-safe:duration-200 group-hover:bg-brand group-hover:text-on-brand"
                >
                  {step.num}
                </span>
                <div className="min-w-0 pt-0.5 min-[960px]:pt-1">
                  <h3 className="m-0 mb-1 text-[1.06rem] font-bold text-ink">{step.title}</h3>
                  <p className="m-0 text-sm text-muted leading-relaxed">{step.body}</p>
                </div>
              </div>
            ))}
          </AnimatedContent>
        </div>
      </section>

      {/* 4. Pickup vs Delivery with React Bits SpotlightCard cursor hover */}
      <section className="py-14 md:py-22" aria-labelledby="ship-title">
        <div className="wrap">
          <AnimatedContent distance={22} duration={0.6} threshold={0.15}>
            <div className="mb-9 max-w-[54ch]">
              <p className="kicker m-0 mb-1.5">Penerimaan barang</p>
              <h2 id="ship-title" className="m-0 text-[clamp(1.75rem,1.3rem+1.6vw,2.6rem)]">
                Ambil sendiri atau diantar ke rumah
              </h2>
            </div>
          </AnimatedContent>

          <AnimatedContent
            distance={28}
            duration={0.6}
            stagger={0.1}
            threshold={0.12}
            className="grid gap-5 md:grid-cols-2"
          >
            <SpotlightCard
              theme="light"
              spotlightColor="var(--brand)"
              intensity={0.28}
              borderGlow={0.85}
              spotlightSize={320}
              flare={false}
              className="!rounded-2xl !p-6 sm:!p-8"
              style={spotlightSurfaceStyle}
            >
              <p className="m-0 mb-2 text-xs font-bold text-ok num">Tanpa ongkir (Rp 0)</p>
              <h3 className="m-0 mb-3 font-head text-2xl font-bold text-ink">
                Ambil di basecamp
              </h3>
              <ul className="m-0 grid gap-2.5 pl-5 text-sm sm:text-[0.96rem] text-muted">
                <li>
                  Lokasi di <strong className="text-ink">{BASECAMP_PASIR_KOJA.name}</strong>, Bandung.
                </li>
                <li>
                  Bebas ambil dan kembalikan pukul <strong className="text-ink">{STORE_CONFIG.hoursLabel}</strong>.
                </li>
                <li>
                  Jika memilih DP 50%, sisa tagihan dilunasi langsung saat pengambilan barang.
                </li>
              </ul>
            </SpotlightCard>

            <SpotlightCard
              theme="light"
              spotlightColor="var(--brand)"
              intensity={0.28}
              borderGlow={0.85}
              spotlightSize={320}
              flare={false}
              className="!rounded-2xl !p-6 sm:!p-8"
              style={spotlightSurfaceStyle}
            >
              <p className="m-0 mb-2 text-xs font-bold text-brand num">
                Mulai {formatRupiah(RENTAL_CONFIG.baseFee)} · Maks. {RENTAL_CONFIG.maxKm} km
              </p>
              <h3 className="m-0 mb-3 font-head text-2xl font-bold text-ink">
                Diantar ke lokasi Anda
              </h3>
              <ul className="m-0 grid gap-2.5 pl-5 text-sm sm:text-[0.96rem] text-muted">
                <li>
                  Ongkir perkiraan{' '}
                  <strong className="text-ink num">{formatRupiah(RENTAL_CONFIG.baseFee)}</strong>{' '}
                  untuk {RENTAL_CONFIG.baseKm} km pertama, lalu{' '}
                  <strong className="text-ink num">{formatRupiah(RENTAL_CONFIG.perKmFee)}</strong>{' '}
                  per km berikutnya.
                </li>
                <li>
                  Tandai titik antar langsung di peta saat checkout untuk melihat estimasi biaya.
                </li>
                <li>
                  Ongkir hanya untuk pengantaran; barang dikembalikan sendiri ke basecamp di akhir sewa.
                </li>
              </ul>
            </SpotlightCard>
          </AnimatedContent>
        </div>
      </section>

      {/* 5. Rental rules (#aturan) + deep ocean night example table */}
      <section className="border-t border-line py-14 md:py-22" id="aturan" aria-labelledby="rules-title">
        <div className="wrap grid items-start gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <AnimatedContent distance={24} duration={0.6} threshold={0.12}>
            <p className="kicker m-0 mb-1.5">Ketentuan penting</p>
            <h2 id="rules-title" className="mb-6 text-[clamp(1.75rem,1.3rem+1.6vw,2.6rem)]">
              Aturan sewa
            </h2>
            <ol className="m-0 list-none p-0 divide-y divide-line border-y border-line">
              {RENTAL_RULES.map((rule, idx) => (
                <li key={rule.title} className="grid grid-cols-[2.2rem_1fr] gap-3 py-4 text-sm sm:text-base">
                  <span className="font-head text-sm font-bold text-brand pt-0.5 num">
                    0{idx + 1}
                  </span>
                  <div>
                    <strong className="text-ink">{rule.title}.</strong>{' '}
                    <span className="text-muted">{rule.body}</span>
                  </div>
                </li>
              ))}
            </ol>
          </AnimatedContent>

          <AnimatedContent distance={28} duration={0.65} delay={0.1} threshold={0.12} className="lg:sticky lg:top-24">
            <div className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="bg-panel-dark px-5 py-4 text-white border-b border-line/40">
                <h3 className="m-0 font-head text-lg font-bold text-white">
                  Contoh hitungan malam
                </h3>
                <p className="mt-1 mb-0 text-xs text-panel-sub">
                  Dihitung dari tanggal kalender (WIB), bukan jam.
                </p>
              </div>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-2 text-left text-xs text-muted">
                    <th scope="col" className="px-5 py-3 font-bold">Ambil</th>
                    <th scope="col" className="px-5 py-3 font-bold">Kembali</th>
                    <th scope="col" className="px-5 py-3 font-bold text-right">Dihitung</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr className="hover:bg-surface-2">
                    <td className="px-5 py-3.5">Sabtu pagi</td>
                    <td className="px-5 py-3.5">Minggu sore</td>
                    <td className="px-5 py-3.5 text-right font-bold text-brand num">1 malam</td>
                  </tr>
                  <tr className="hover:bg-surface-2">
                    <td className="px-5 py-3.5">Sabtu sore</td>
                    <td className="px-5 py-3.5">Senin pagi</td>
                    <td className="px-5 py-3.5 text-right font-bold text-brand num">2 malam</td>
                  </tr>
                  <tr className="hover:bg-surface-2">
                    <td className="px-5 py-3.5">Sabtu 07.00</td>
                    <td className="px-5 py-3.5">Sabtu 18.00</td>
                    <td className="px-5 py-3.5 text-right font-bold text-brand num">1 malam</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </AnimatedContent>
        </div>
      </section>

      {/* 6. Basecamp Pasir Koja (#lokasi) with signature chevron motif */}
      <section className="border-t border-line bg-surface-2 py-14 md:py-22" id="lokasi" aria-labelledby="place-title">
        <div className="wrap grid items-center gap-9 md:grid-cols-2 lg:gap-16">
          <AnimatedContent distance={24} duration={0.6} threshold={0.14}>
            <p className="kicker m-0 mb-1.5">Lokasi & kontak</p>
            <h2 id="place-title" className="mb-5 text-[clamp(1.75rem,1.3rem+1.6vw,2.6rem)]">
              {BASECAMP_PASIR_KOJA.name}
            </h2>
            <dl className="mb-7 grid gap-y-3 sm:grid-cols-[max-content_1fr] sm:gap-x-6 text-sm sm:text-base">
              <dt className="text-muted">Alamat</dt>
              <dd className="m-0 font-semibold text-ink">{BASECAMP_PASIR_KOJA.address}</dd>
              <dt className="text-muted">Jam buka</dt>
              <dd className="m-0 font-semibold text-ink">{STORE_CONFIG.hoursLabel}</dd>
              <dt className="text-muted">WhatsApp / Telp</dt>
              <dd className="m-0 font-semibold text-ink num">{STORE_CONFIG.phoneDisplay}</dd>
            </dl>
            <div className="flex flex-wrap gap-3">
              <a
                href={STORE_CONFIG.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                Chat WhatsApp
                <span className="sr-only"> (membuka tab baru)</span>
              </a>
              <a href={STORE_CONFIG.telUrl} className="btn">
                Telepon
              </a>
              <a
                href={STORE_CONFIG.mapsSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-plain"
              >
                Buka di Google Maps
                <span className="sr-only"> (membuka tab baru)</span>
              </a>
            </div>
          </AnimatedContent>

          <AnimatedContent distance={28} duration={0.65} delay={0.08} threshold={0.14}>
            <figure className="group m-0 grid justify-items-center gap-4">
              <div className="frame-chevron w-full overflow-hidden bg-surface">
                <Image
                  src="/img/beach.webp"
                  alt="Pantai berpasir putih dengan dahan cemara laut dari katalog Samudra Adventure"
                  width={960}
                  height={902}
                  sizes="(max-width: 768px) 100vw, 46vw"
                  className="w-full aspect-[4/3] object-cover object-[50%_60%] motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-104"
                />
              </div>
              <Image
                src="/img/tagline-navy.png"
                alt={STORE_CONFIG.tagline}
                width={400}
                height={76}
                className="brand-img w-[200px] h-auto"
              />
            </figure>
          </AnimatedContent>
        </div>
      </section>

      {/* Closing focused CTA strip */}
      <section className="py-12 md:py-16" aria-labelledby="cta-bottom-title">
        <div className="wrap">
          <AnimatedContent distance={22} duration={0.6} threshold={0.15}>
            <div className="flex flex-col items-center justify-between gap-6 rounded-3xl border border-[var(--cta-band-border)] bg-[var(--cta-band-bg)] px-6 py-10 text-center text-[var(--cta-band-ink)] sm:px-10 md:flex-row md:text-left">
              <div className="max-w-[46ch]">
                <h2 id="cta-bottom-title" className="m-0 text-[clamp(1.5rem,1.2rem+1.2vw,2.1rem)] text-[var(--cta-band-ink)]">
                  Cek ketersediaan untuk jadwal Anda
                </h2>
                <p className="mt-1.5 mb-0 text-sm sm:text-base text-[var(--cta-band-sub)]">
                  Pilih tanggal ambil dan kembali di katalog untuk melihat sisa unit per varian.
                </p>
              </div>
              <Magnet padding={36} magnetStrength={4} maxOffset={8}>
                <Link href="/shop" className="btn btn-hero-white btn-lg shrink-0">
                  Buka katalog sekarang
                </Link>
              </Magnet>
            </div>
          </AnimatedContent>
        </div>
      </section>
    </>
  );
}
