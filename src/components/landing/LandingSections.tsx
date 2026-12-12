import Link from 'next/link';
import Image from 'next/image';
import type { Category } from '@/types/domain';
import { BASECAMP_PASIR_KOJA, STORE_CONFIG } from '@/lib/config/store';
import { RENTAL_CONFIG } from '@/lib/rental/config';
import { formatRupiah } from '@/lib/rental/pricing';
import { RentalStepper } from './RentalStepper';

interface LandingSectionsProps {
  categories: Category[];
  productCount: number;
}

const SIMPLE_RULES = [
  {
    title: 'Dihitung per malam',
    body: 'Kembali di hari yang sama tetap 1 malam (maks. 10 hari).',
  },
  {
    title: 'Jam operasional 06.00 - 20.00 WIB',
    body: 'Lewat pukul 20.00 dikenai biaya sewa tambahan.',
  },
  {
    title: `Antar maks. ${RENTAL_CONFIG.maxKm} km`,
    body: `Mulai ${formatRupiah(RENTAL_CONFIG.baseFee)} (${RENTAL_CONFIG.baseKm} km pertama). Pengembalian ke basecamp.`,
  },
  {
    title: 'DP 50% atau lunas via QRIS',
    body: 'Sisa DP dibayar saat pengambilan barang.',
  },
  {
    title: 'Jaga barang sewaan',
    body: 'Dilarang merokok di dalam tenda. Gas dan ponco dijual baru.',
  },
] as const;

export function LandingSections({ categories, productCount }: LandingSectionsProps) {
  const [leadCategory, ...otherCategories] = categories;

  return (
    <>
      {/* 1. Categories */}
      <section className="py-12 md:py-16" aria-labelledby="cat-title">
        <div className="wrap">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="cat-title" className="m-0 text-[clamp(1.6rem,1.25rem+1.3vw,2.2rem)]">
              Kategori
            </h2>
            <Link href="/shop" className="btn btn-sm">
              Semua {productCount} barang
            </Link>
          </div>

          {leadCategory && (
            <div className="grid gap-4 lg:grid-cols-[1.05fr_1.95fr]">
              <Link
                href={`/shop?category=${leadCategory.slug}`}
                className="group relative flex min-h-[260px] lg:min-h-[320px] flex-col justify-end overflow-hidden rounded-2xl border border-line bg-panel-scrim text-white no-underline"
              >
                <Image
                  src={leadCategory.imagePath}
                  alt=""
                  fill
                  sizes="(max-width: 1024px) 100vw, 36vw"
                  className="object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(var(--panel-scrim-rgb), 0.1) 25%, rgba(var(--panel-scrim-rgb), 0.85) 100%)',
                  }}
                />
                <span className="relative z-10 p-5">
                  <strong className="block font-head text-2xl font-bold text-white">
                    {leadCategory.name}
                  </strong>
                  <span className="mt-0.5 block text-xs font-semibold text-panel-kicker num">
                    Mulai {formatRupiah(leadCategory.minPrice)}/malam
                  </span>
                </span>
              </Link>

              <div className="grid gap-3.5 sm:grid-cols-2 content-start">
                {otherCategories.map((cat, idx) => (
                  <Link
                    key={cat.slug}
                    href={`/shop?category=${cat.slug}`}
                    className={`group grid grid-cols-[72px_1fr] items-center gap-3.5 rounded-2xl border border-line bg-surface p-3 text-ink no-underline transition-colors hover:border-brand ${
                      idx === otherCategories.length - 1 ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <div className="h-[72px] w-[72px] overflow-hidden rounded-xl bg-surface-2">
                      <Image
                        src={cat.imagePath}
                        alt=""
                        width={280}
                        height={280}
                        sizes="72px"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="min-w-0">
                      <strong className="block font-head text-base sm:text-[1.06rem] font-bold group-hover:text-brand">
                        {cat.name}
                      </strong>
                      <span className="mt-0.5 block text-xs font-semibold text-muted num">
                        Mulai {formatRupiah(cat.minPrice)}/malam
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Horizontal 4-step workflow */}
      <section className="border-y border-line bg-surface-2 py-12 md:py-16" aria-labelledby="flow-title">
        <div className="wrap">
          <h2 id="flow-title" className="m-0 mb-8 text-center text-[clamp(1.6rem,1.25rem+1.3vw,2.2rem)]">
            Cara sewa
          </h2>
          <RentalStepper />
        </div>
      </section>

      {/* 3. Rental rules & night count (#aturan) */}
      <section className="py-12 md:py-16" id="aturan" aria-labelledby="rules-title">
        <div className="wrap grid items-start gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
          <div>
            <h2 id="rules-title" className="m-0 mb-5 text-[clamp(1.6rem,1.25rem+1.3vw,2.2rem)]">
              Aturan sewa
            </h2>
            <ol className="m-0 list-none divide-y divide-line border-y border-line p-0">
              {SIMPLE_RULES.map((rule, idx) => (
                <li
                  key={rule.title}
                  className="grid grid-cols-[2rem_1fr] gap-3 py-3.5 text-sm sm:text-[0.95rem]"
                >
                  <span className="font-head text-xs font-bold text-brand pt-1 num">
                    0{idx + 1}
                  </span>
                  <div>
                    <strong className="text-ink">{rule.title}.</strong>{' '}
                    <span className="text-muted">{rule.body}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="border-b border-line bg-surface-2 px-5 py-3.5">
              <h3 className="m-0 font-head text-base font-bold text-ink">
                Contoh hitungan malam
              </h3>
            </div>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th scope="col" className="px-5 py-2.5 font-semibold">Ambil</th>
                  <th scope="col" className="px-5 py-2.5 font-semibold">Kembali</th>
                  <th scope="col" className="px-5 py-2.5 font-semibold text-right">Hitungan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <tr>
                  <td className="px-5 py-3">Sabtu pagi</td>
                  <td className="px-5 py-3">Minggu sore</td>
                  <td className="px-5 py-3 text-right font-bold text-brand num">1 malam</td>
                </tr>
                <tr>
                  <td className="px-5 py-3">Sabtu sore</td>
                  <td className="px-5 py-3">Senin pagi</td>
                  <td className="px-5 py-3 text-right font-bold text-brand num">2 malam</td>
                </tr>
                <tr>
                  <td className="px-5 py-3">Sabtu 07.00</td>
                  <td className="px-5 py-3">Sabtu 18.00</td>
                  <td className="px-5 py-3 text-right font-bold text-brand num">1 malam</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 4. Location & contact (#lokasi) */}
      <section className="border-t border-line bg-surface-2 py-12 md:py-16" id="lokasi" aria-labelledby="place-title">
        <div className="wrap grid items-center gap-8 md:grid-cols-2 lg:gap-14">
          <div>
            <h2 id="place-title" className="m-0 mb-4 text-[clamp(1.6rem,1.25rem+1.3vw,2.2rem)]">
              {BASECAMP_PASIR_KOJA.name}
            </h2>
            <dl className="m-0 mb-6 grid gap-y-2.5 sm:grid-cols-[max-content_1fr] sm:gap-x-5 text-sm sm:text-[0.95rem]">
              <dt className="text-muted">Alamat</dt>
              <dd className="m-0 font-semibold text-ink">{BASECAMP_PASIR_KOJA.address}</dd>
              <dt className="text-muted">Jam buka</dt>
              <dd className="m-0 font-semibold text-ink">06.00 - 20.00 WIB</dd>
              <dt className="text-muted">WhatsApp</dt>
              <dd className="m-0 font-semibold text-ink num">{STORE_CONFIG.phoneDisplay}</dd>
            </dl>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={STORE_CONFIG.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                WhatsApp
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
                Google Maps
                <span className="sr-only"> (membuka tab baru)</span>
              </a>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <iframe
              title={`Peta lokasi ${BASECAMP_PASIR_KOJA.name}`}
              src="https://www.openstreetmap.org/export/embed.html?bbox=107.5747%2C-6.9318%2C107.5947%2C-6.9178&layer=mapnik&marker=-6.9248%2C107.5847"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="block h-[260px] sm:h-[300px] w-full border-0"
            />
          </div>
        </div>
      </section>
    </>
  );
}
