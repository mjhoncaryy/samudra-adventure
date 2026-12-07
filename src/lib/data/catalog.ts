import type { Category, CategorySlug, Product, ProductKind, ProductVariant } from '@/types/domain';

export const DEFAULT_DUMMY_STOCK = 5;

export const CATEGORIES: Category[] = [
  {
    id: 1,
    slug: 'tenda',
    name: 'Tenda',
    summary: 'Kapasitas 2, 4, dan 6 orang, satu atau dua lapis.',
    imagePath: '/img/products/tenda-4p-dl-lwy4.webp',
    minPrice: 25000,
    sortOrder: 1,
  },
  {
    id: 2,
    slug: 'pelengkap',
    name: 'Pelengkap',
    summary: 'Flysheet, matras, sleeping bag, meja dan kursi lipat.',
    imagePath: '/img/products/meja-lipat.webp',
    minPrice: 5000,
    sortOrder: 2,
  },
  {
    id: 3,
    slug: 'penerangan',
    name: 'Penerangan',
    summary: 'Lampu tenda, senter, headlamp, lampu sorot.',
    imagePath: '/img/products/lampu-sorot.webp',
    minPrice: 5000,
    sortOrder: 3,
  },
  {
    id: 4,
    slug: 'hiking-gear',
    name: 'Hiking Gear',
    summary: 'Carrier 25 sampai 60 L, sepatu, jaket, ponco.',
    imagePath: '/img/products/carrier-60l.webp',
    minPrice: 5000,
    sortOrder: 4,
  },
  {
    id: 5,
    slug: 'alat-masak',
    name: 'Alat Masak',
    summary: 'Kompor, grill, nesting, gas portable.',
    imagePath: '/img/products/nesting-3in1.webp',
    minPrice: 3000,
    sortOrder: 5,
  },
  {
    id: 6,
    slug: 'hiburan',
    name: 'Hiburan',
    summary: 'Speaker karaoke, lampu hias, powerbank.',
    imagePath: '/img/products/speaker-portable.webp',
    minPrice: 10000,
    sortOrder: 6,
  },
];

interface VariantSeed {
  name: string;
  spec?: string;
  imagePath?: string;
}

interface ProductSeed {
  slug: string;
  categorySlug: CategorySlug;
  name: string;
  kind?: ProductKind;
  price: number;
  compareAtPrice?: number;
  priceNote?: string;
  shortSpec: string;
  description: string;
  includes?: string[];
  notes?: string;
  variantLabel?: string;
  variants: (string | VariantSeed)[];
}

function slugifyVariant(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const RAW_PRODUCTS: ProductSeed[] = [
  // 1. Tenda (5)
  {
    slug: 'tenda-2p-sl',
    categorySlug: 'tenda',
    name: 'Tenda 2P Single Layer',
    price: 25000,
    shortSpec: '2 orang, satu lapis, tahan hujan ringan. 205x140x100 cm.',
    description: 'Kapasitas 2 orang, satu lapis, tahan hujan ringan. Ukuran 205x140x100 cm. Model Tendaki Easy Dome 2.',
    includes: ['Tenda', 'Frame', 'Pasak', 'Tali'],
    variants: ['Tendaki Easy Dome 2'],
  },
  {
    slug: 'tenda-2p-dl',
    categorySlug: 'tenda',
    name: 'Tenda 2P Double Layer',
    price: 45000,
    shortSpec: '2 orang, dua lapis, frame alloy ultralight, 2 pintu.',
    description: 'Kapasitas 2 orang, dua lapis, tahan hujan deras, frame alloy ultralight, 2 pintu. Ukuran 210x(140+50)x110 cm. Model Compass LWY 2.',
    includes: ['Tenda luar dan dalam', 'Frame', 'Pasak', 'Tali'],
    variants: ['Compass LWY 2'],
  },
  {
    slug: 'tenda-4p-sl',
    categorySlug: 'tenda',
    name: 'Tenda 4P Single Layer',
    price: 35000,
    shortSpec: '4 orang, satu lapis, tahan hujan ringan. 210x210x130 cm.',
    description: 'Kapasitas 4 orang, satu lapis, tahan hujan ringan. Ukuran 210x210x130 cm. Model Tendaki Easy Dome 4.',
    includes: ['Tenda', 'Frame', 'Pasak', 'Tali'],
    variants: ['Tendaki Easy Dome 4'],
  },
  {
    slug: 'tenda-4p-dl',
    categorySlug: 'tenda',
    name: 'Tenda 4P Double Layer',
    price: 50000,
    shortSpec: '4 orang, dua lapis, tahan hujan deras. 2 pilihan model.',
    description: 'Kapasitas 4 orang, dua lapis, tahan hujan deras. Tersedia dua pilihan model dengan harga sama dan stok terpisah.',
    includes: ['Tenda luar dan dalam', 'Frame', 'Pasak', 'Tali'],
    variantLabel: 'Model',
    variants: [
      {
        name: 'Tendaki Borneo 4',
        spec: 'Outer (100+220)x250x135 cm, inner 210x240x130 cm.',
        imagePath: '/img/products/tenda-4p-dl.webp',
      },
      {
        name: 'Compass LWY 4',
        spec: '2 pintu depan belakang, 210x(60+180+60)x130 cm.',
        imagePath: '/img/products/tenda-4p-dl-lwy4.webp',
      },
    ],
  },
  {
    slug: 'tenda-6p',
    categorySlug: 'tenda',
    name: 'Tenda 6P',
    price: 70000,
    shortSpec: '6 orang, dua lapis, 2 pintu depan samping, teras luas.',
    description: 'Kapasitas 6 orang, dua lapis, tahan hujan deras, 2 pintu depan samping, teras luas. Ukuran 220x(180+250)x160 cm. Model Forester Enigma 6.',
    includes: ['Tenda luar dan dalam', 'Frame', 'Pasak', 'Tali'],
    variants: ['Forester Enigma 6'],
  },

  // 2. Pelengkap (12)
  {
    slug: 'flysheet',
    categorySlug: 'pelengkap',
    name: 'Flysheet',
    price: 15000,
    shortSpec: '3x4 m, 19 lubang. Tidak termasuk tiang, tali, pasak.',
    description: 'Atap tambahan atau tenda sementara, ukuran 3x4 m dengan 19 lubang pengait.',
    notes: 'Hanya flysheet, tidak termasuk tiang, tali, dan pasak.',
    variants: ['Standar'],
  },
  {
    slug: 'footprint-krakatoa',
    categorySlug: 'pelengkap',
    name: 'Footprint Krakatoa',
    price: 5000,
    shortSpec: 'Alas tenda atau duduk, 210x220 cm.',
    description: 'Alas di bawah tenda atau tempat duduk, ukuran 210x220 cm.',
    variants: ['Standar'],
  },
  {
    slug: 'footprint-dhaulagiri',
    categorySlug: 'pelengkap',
    name: 'Footprint Dhaulagiri',
    price: 10000,
    shortSpec: 'Alas tenda atau duduk, 200x200 cm.',
    description: 'Alas di bawah tenda atau tempat duduk, ukuran 200x200 cm.',
    variants: ['Standar'],
  },
  {
    slug: 'matras-spons',
    categorySlug: 'pelengkap',
    name: 'Matras Spons',
    price: 5000,
    shortSpec: 'Untuk 1 orang, 180x60 cm.',
    description: 'Matras spons gulung untuk 1 orang, ukuran 180x60 cm.',
    variants: ['Standar'],
  },
  {
    slug: 'matras-aluminium',
    categorySlug: 'pelengkap',
    name: 'Matras Aluminium 2x2 m',
    price: 15000,
    shortSpec: 'Untuk 2-3 orang, terbuka 200x200 cm.',
    description: 'Matras aluminium untuk 2-3 orang, ukuran terbuka 200x200 cm, ukuran kemasan 50x16 cm.',
    variants: ['Standar'],
  },
  {
    slug: 'sleeping-bag',
    categorySlug: 'pelengkap',
    name: 'Sleeping Bag',
    price: 10000,
    shortSpec: 'Ukuran (175+25)x75 cm. 2 pilihan bahan polar.',
    description: 'Kantong tidur ukuran (175+25)x75 cm dengan dua pilihan lapisan dalam.',
    variantLabel: 'Jenis',
    variants: ['Polar Bulu Tebal', 'Polar Non Bulu'],
  },
  {
    slug: 'hammock',
    categorySlug: 'pelengkap',
    name: 'Hammock',
    price: 10000,
    shortSpec: 'Ayunan gantung untuk berkemah.',
    description: 'Hammock untuk bersantai di area perkemahan.',
    variants: ['Standar'],
  },
  {
    slug: 'tiang-flysheet',
    categorySlug: 'pelengkap',
    name: 'Tiang Flysheet',
    price: 10000,
    shortSpec: 'Panjang 2 m, isi 2 tiang.',
    description: 'Set tiang penyangga flysheet, panjang 2 m.',
    includes: ['2 tiang flysheet'],
    variants: ['Standar'],
  },
  {
    slug: 'tali-guyline',
    categorySlug: 'pelengkap',
    name: 'Tali Guyline',
    price: 5000,
    shortSpec: 'Panjang 2 m, isi 8 tali.',
    description: 'Tali pengikat tambahan untuk tenda atau flysheet, panjang 2 m.',
    includes: ['8 tali guyline'],
    variants: ['Standar'],
  },
  {
    slug: 'pasak-besi',
    categorySlug: 'pelengkap',
    name: 'Pasak Besi',
    price: 5000,
    shortSpec: 'Isi 10 pcs.',
    description: 'Set pasak besi tambahan untuk tenda atau flysheet.',
    includes: ['10 pasak besi'],
    variants: ['Standar'],
  },
  {
    slug: 'meja-lipat',
    categorySlug: 'pelengkap',
    name: 'Meja Lipat',
    price: 22000,
    shortSpec: 'Aluminium, 56x40.5x40 cm.',
    description: 'Meja lipat camping bahan aluminium, ukuran 56x40.5x40 cm.',
    variants: ['Standar'],
  },
  {
    slug: 'kursi-lipat',
    categorySlug: 'pelengkap',
    name: 'Kursi Lipat',
    price: 12000,
    shortSpec: 'Ukuran 58x36x36 cm.',
    description: 'Kursi lipat camping ukuran 58x36x36 cm.',
    variants: ['Standar'],
  },

  // 3. Penerangan (5)
  {
    slug: 'lampu-tenda',
    categorySlug: 'penerangan',
    name: 'Lampu Tenda',
    price: 5000,
    shortSpec: 'Lentera dan senter, bisa digantung. Baterai penuh.',
    description: 'Fungsi lentera dan senter, cocok di dalam tenda, bisa digantung. Kondisi baterai penuh.',
    includes: ['Lampu tenda', 'Baterai'],
    notes: 'Baterai termasuk barang sewaan dan wajib dikembalikan.',
    variants: ['Standar'],
  },
  {
    slug: 'senter',
    categorySlug: 'penerangan',
    name: 'Senter',
    price: 5000,
    shortSpec: 'TaffLed XM-P50, waterproof, zoom, 5 mode cahaya.',
    description: 'Senter TaffLed XM-P50, waterproof, fungsi zoom, 5 mode cahaya. Kondisi baterai penuh.',
    includes: ['Senter', 'Baterai'],
    notes: 'Baterai termasuk barang sewaan dan wajib dikembalikan.',
    variants: ['Standar'],
  },
  {
    slug: 'lampu-bakpao',
    categorySlug: 'penerangan',
    name: 'Lampu Bakpao',
    price: 5000,
    shortSpec: 'Cocok di dalam tenda, bisa digantung, full charge.',
    description: 'Lampu gantung kompak untuk di dalam tenda, kondisi full charge saat diambil.',
    variants: ['Standar'],
  },
  {
    slug: 'headlamp',
    categorySlug: 'penerangan',
    name: 'Headlamp',
    price: 5000,
    shortSpec: 'Untuk kegiatan outdoor, kondisi full charge.',
    description: 'Lampu kepala untuk pendakian dan kegiatan outdoor, kondisi full charge saat diambil.',
    variants: ['Standar'],
  },
  {
    slug: 'lampu-sorot',
    categorySlug: 'penerangan',
    name: 'Lampu Sorot',
    price: 20000,
    shortSpec: 'Sinar putih, kuning, netral, hazard. Full charge.',
    description: 'Penerangan outdoor dengan pilihan sinar putih, kuning, netral, dan hazard. Kondisi full charge saat diambil.',
    variants: ['Standar'],
  },

  // 4. Hiking Gear (11)
  {
    slug: 'carrier-60l',
    categorySlug: 'hiking-gear',
    name: 'Tas Carrier 60L',
    price: 25000,
    shortSpec: 'Kapasitas 60 L.',
    description: 'Tas gunung carrier kapasitas 60 L untuk perjalanan multi-hari.',
    variants: ['Standar'],
  },
  {
    slug: 'carrier-45l',
    categorySlug: 'hiking-gear',
    name: 'Tas Carrier 45L',
    price: 20000,
    shortSpec: 'Kapasitas 45 L.',
    description: 'Tas gunung carrier kapasitas 45 L.',
    variants: ['Standar'],
  },
  {
    slug: 'carrier-35l',
    categorySlug: 'hiking-gear',
    name: 'Tas Carrier 35L',
    price: 15000,
    shortSpec: 'Kapasitas 35 L.',
    description: 'Tas gunung carrier kapasitas 35 L.',
    variants: ['Standar'],
  },
  {
    slug: 'daypack-25l',
    categorySlug: 'hiking-gear',
    name: 'Tas Daypack 25L',
    price: 15000,
    shortSpec: 'Kapasitas 25 L.',
    description: 'Tas daypack kapasitas 25 L untuk tektok atau perjalanan singkat.',
    variants: ['Standar'],
  },
  {
    slug: 'sepatu-gunung',
    categorySlug: 'hiking-gear',
    name: 'Sepatu Gunung',
    price: 22000,
    shortSpec: 'Tersedia ukuran 37 sampai 44.',
    description: 'Sepatu gunung untuk jalur pendakian. Pilih ukuran sebelum menambahkan ke keranjang.',
    variantLabel: 'Ukuran',
    variants: ['37', '38', '39', '40', '41', '42', '43', '44'],
  },
  {
    slug: 'trekking-pole',
    categorySlug: 'hiking-gear',
    name: 'Trekking Pole',
    price: 5000,
    shortSpec: 'Panjang 65-135 cm, anti shock.',
    description: 'Tongkat pendakian dengan panjang dapat diatur 65-135 cm dan fitur anti shock.',
    variants: ['Standar'],
  },
  {
    slug: 'jaket',
    categorySlug: 'hiking-gear',
    name: 'Jaket',
    price: 15000,
    shortSpec: 'Luar polyester, dalam polar. Ukuran M, L, XL.',
    description: 'Jaket outdoor dengan lapisan luar polyester dan lapisan dalam polar.',
    variantLabel: 'Ukuran',
    variants: ['M', 'L', 'XL'],
  },
  {
    slug: 'celana-pdl',
    categorySlug: 'hiking-gear',
    name: 'Celana PDL',
    price: 15000,
    shortSpec: 'Tetron rayon ripstop, 6 saku. Ukuran S sampai XL.',
    description: 'Celana PDL bahan tetron rayon ripstop, dilengkapi 6 saku dan ikat pinggang samping.',
    variantLabel: 'Ukuran',
    variants: ['S', 'M', 'L', 'XL'],
  },
  {
    slug: 'gaiter',
    categorySlug: 'hiking-gear',
    name: 'Gaiter',
    price: 10000,
    priceNote: 'per pasang',
    shortSpec: 'Harga per pasang. Menahan pasir dan kerikil.',
    description: 'Pelindung kaki untuk mencegah pasir dan kerikil masuk ke dalam sepatu.',
    notes: 'Harga berlaku per pasang. Jumlah unit dihitung per pasang.',
    variants: ['Standar'],
  },
  {
    slug: 'ponco-tni',
    categorySlug: 'hiking-gear',
    name: 'Ponco TNI',
    price: 10000,
    shortSpec: 'Bahan Paratex, bisa jadi tenda darurat.',
    description: 'Jas hujan multifungsi standar TNI, bahan Paratex, dapat digunakan sebagai tenda darurat.',
    variants: ['Standar'],
  },
  {
    slug: 'ponco-eva',
    categorySlug: 'hiking-gear',
    name: 'Ponco Sekali Pakai',
    kind: 'sale',
    price: 10000,
    shortSpec: 'Plastik EVA, lentur, tidak mudah sobek.',
    description: 'Ponco plastik EVA yang lentur dan tidak mudah sobek.',
    notes: 'Barang beli (bukan sewa), tidak dikalikan jumlah malam dan tidak perlu dikembalikan.',
    variants: ['Standar'],
  },

  // 5. Alat Masak (11)
  {
    slug: 'kompor-mawar',
    categorySlug: 'alat-masak',
    name: 'Kompor Mawar',
    price: 10000,
    shortSpec: 'Windproof. Belum termasuk gas.',
    description: 'Kompor camping windproof model mawar.',
    notes: 'Belum termasuk gas.',
    variants: ['Standar'],
  },
  {
    slug: 'kompor-koper',
    categorySlug: 'alat-masak',
    name: 'Kompor Koper',
    price: 15000,
    shortSpec: 'Kompor portable. Belum termasuk gas.',
    description: 'Kompor portable dengan koper penyimpanan.',
    notes: 'Belum termasuk gas.',
    variants: ['Standar'],
  },
  {
    slug: 'kompor-cosmos',
    categorySlug: 'alat-masak',
    name: 'Kompor Cosmos',
    price: 20000,
    shortSpec: 'Ukuran ringkas. Belum termasuk gas.',
    description: 'Kompor portable Cosmos dengan ukuran ringkas.',
    notes: 'Belum termasuk gas.',
    variants: ['Standar'],
  },
  {
    slug: 'grill-kotak',
    categorySlug: 'alat-masak',
    name: 'Grill Kotak',
    price: 15000,
    shortSpec: 'Panggangan kotak untuk berkemah.',
    description: 'Alat panggang kotak untuk keperluan memasak saat berkemah.',
    variants: ['Standar'],
  },
  {
    slug: 'grill-jumbo',
    categorySlug: 'alat-masak',
    name: 'Grill Jumbo',
    price: 20000,
    shortSpec: 'Ukuran 45x25 cm.',
    description: 'Alat panggang ukuran jumbo 45x25 cm.',
    variants: ['Standar'],
  },
  {
    slug: 'gas-portable',
    categorySlug: 'alat-masak',
    name: 'Gas Portable',
    kind: 'sale',
    price: 20000,
    shortSpec: 'Beli baru, tersegel, Tokai 235 g.',
    description: 'Tabung gas portable Tokai 235 g kondisi baru dan tersegel.',
    notes: 'Barang beli (bukan sewa), tidak dikalikan jumlah malam dan tidak perlu dikembalikan.',
    variants: ['Standar'],
  },
  {
    slug: 'nesting-3in1',
    categorySlug: 'alat-masak',
    name: 'Nesting 3 in 1',
    price: 20000,
    shortSpec: 'DS308: teko, wajan, panci + tutup, 3 mangkok mini.',
    description: 'Set alat masak camping DS308 untuk kelompok.',
    includes: ['1 teko', '1 wajan', '1 panci + tutup', '3 mangkok mini', '1 sendok sayur', '1 centong'],
    variants: ['Standar'],
  },
  {
    slug: 'nesting-2in1',
    categorySlug: 'alat-masak',
    name: 'Nesting 2 in 1',
    price: 12000,
    shortSpec: 'DS200: wajan, panci + tutup, 2 mangkok mini.',
    description: 'Set alat masak camping DS200 yang ringkas.',
    includes: ['1 wajan', '1 panci + tutup', '2 mangkok mini', '1 sendok sayur', '1 centong'],
    variants: ['Standar'],
  },
  {
    slug: 'gelas-carabiner',
    categorySlug: 'alat-masak',
    name: 'Gelas Carabiner',
    price: 5000,
    shortSpec: 'Stainless steel 220 mL, dengan tutup.',
    description: 'Gelas stainless steel 220 mL dengan gagang carabiner dan tutup.',
    includes: ['Gelas carabiner', 'Tutup gelas'],
    variants: ['Standar'],
  },
  {
    slug: 'jerigen-lipat',
    categorySlug: 'alat-masak',
    name: 'Jerigen Lipat',
    price: 3000,
    shortSpec: 'Pilihan 5 L atau 10 L, harga sama.',
    description: 'Wadah air lipat yang mudah dibawa. Tersedia kapasitas 5 L dan 10 L dengan harga sama.',
    variantLabel: 'Kapasitas',
    variants: ['5 L', '10 L'],
  },
  {
    slug: 'egg-holder',
    categorySlug: 'alat-masak',
    name: 'Egg Holder',
    price: 3000,
    shortSpec: 'Kapasitas 6 telur.',
    description: 'Wadah pelindung telur kapasitas 6 butir agar tidak pecah di perjalanan.',
    variants: ['Standar'],
  },

  // 6. Hiburan (4)
  {
    slug: 'speaker-portable',
    categorySlug: 'hiburan',
    name: 'Speaker Portable',
    price: 30000,
    compareAtPrice: 50000,
    shortSpec: 'LAD LD-18, mic karaoke wireless, Bluetooth, 10 W.',
    description: 'Speaker portable LAD LD-18 Series, 10 W, dengan mic karaoke wireless, Bluetooth, radio FM, slot microSD, dan USB.',
    includes: ['Speaker', 'Mic karaoke wireless', 'Baterai'],
    variants: ['Standar'],
  },
  {
    slug: 'lampu-hias-6m',
    categorySlug: 'hiburan',
    name: 'Lampu Hias 6 m',
    price: 10000,
    shortSpec: 'Mode nyala dan kelap-kelip, AA x3 atau USB.',
    description: 'Lampu hias panjang 6 m dengan mode nyala dan kelap-kelip. Daya baterai AA x3 atau USB.',
    includes: ['Lampu hias 6 m', 'Baterai'],
    variants: ['Standar'],
  },
  {
    slug: 'lampu-hias-10m',
    categorySlug: 'hiburan',
    name: 'Lampu Hias 10 m',
    price: 15000,
    shortSpec: 'Mode nyala dan kelap-kelip, AA x3 atau USB.',
    description: 'Lampu hias panjang 10 m dengan mode nyala dan kelap-kelip. Daya baterai AA x3 atau USB.',
    includes: ['Lampu hias 10 m', 'Baterai'],
    variants: ['Standar'],
  },
  {
    slug: 'powerbank',
    categorySlug: 'hiburan',
    name: 'Powerbank 10.000 mAh',
    price: 10000,
    shortSpec: 'Kapasitas 10.000 mAh, 2 output.',
    description: 'Powerbank kapasitas 10.000 mAh dengan 2 port output.',
    variants: ['Standar'],
  },
];

export const SEED_PRODUCTS: Product[] = RAW_PRODUCTS.map((item, idx) => {
  const productId = `prod_${item.slug}`;
  const variants: ProductVariant[] = item.variants.map((v, vIdx) => {
    const obj: VariantSeed = typeof v === 'string' ? { name: v } : v;
    return {
      id: `var_${item.slug}_${slugifyVariant(obj.name)}`,
      productId,
      name: obj.name,
      spec: obj.spec,
      imagePath: obj.imagePath,
      stock: DEFAULT_DUMMY_STOCK,
      sortOrder: vIdx + 1,
      isActive: true,
    };
  });

  return {
    id: productId,
    slug: item.slug,
    categorySlug: item.categorySlug,
    name: item.name,
    kind: item.kind ?? 'rental',
    price: item.price,
    compareAtPrice: item.compareAtPrice ?? null,
    priceNote: item.priceNote ?? null,
    shortSpec: item.shortSpec,
    description: item.description,
    includes: item.includes ?? [],
    notes: item.notes ?? null,
    variantLabel: item.variantLabel ?? null,
    imagePath: `/img/products/${item.slug}.webp`,
    isActive: true,
    sortOrder: idx + 1,
    variants,
  };
});

export function getCategoryBySlug(slug: string): Category | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

export function getSeedProductBySlug(slug: string): Product | undefined {
  return SEED_PRODUCTS.find((p) => p.slug === slug);
}

export function applyCatalogOverrides(
  products: Product[],
  priceOverrides: Record<string, { price: number; compareAtPrice: number | null }>,
  stockOverrides: Record<string, number>,
): Product[] {
  return products.map((product) => {
    const pOver = priceOverrides[product.id];
    const variants = product.variants.map((variant) => ({
      ...variant,
      stock: stockOverrides[variant.id] ?? variant.stock,
    }));
    return {
      ...product,
      price: pOver ? pOver.price : product.price,
      compareAtPrice: pOver ? pOver.compareAtPrice : product.compareAtPrice,
      variants,
    };
  });
}

export function findVariantWithProduct(
  products: Product[],
  variantId: string,
): { product: Product; variant: ProductVariant } | null {
  for (const product of products) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (variant) return { product, variant };
  }
  return null;
}
