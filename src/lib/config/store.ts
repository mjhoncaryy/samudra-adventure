import type { Basecamp } from '@/types/domain';

export const STORE_CONFIG = {
  brandName: 'Samudra Adventure',
  tagline: 'explore the unseen',
  phoneRaw: '0895707775777',
  phoneDisplay: '0895-7077-75777',
  phoneE164: '+62895707775777',
  whatsappUrl: 'https://wa.me/62895707775777',
  telUrl: 'tel:+62895707775777',
  hoursLabel: '06.00 sampai 20.00 WIB',
  openHour: 6,
  closeHour: 20,
  mapsSearchUrl:
    'https://www.google.com/maps/search/?api=1&query=Jl.+Terusan+Pasir+Koja+Gg.+Raden+Dewi+RT05+RW02+Bandung',
} as const;

// Approximate geocode for Jl. Terusan Pasir Koja Gg. Raden Dewi RT05 RW02, Bandung.
export const BASECAMP_PASIR_KOJA: Basecamp = {
  id: 1,
  slug: 'pasir-koja',
  name: 'Basecamp Pasir Koja',
  address: 'Jl. Terusan Pasir Koja Gg. Raden Dewi RT05 RW02, Bandung',
  lat: -6.9248,
  lng: 107.5847,
  isActive: true,
};

export const RENTAL_RULES = [
  {
    title: 'Harga dihitung per malam',
    body: 'Dihitung sejak barang diambil. Ambil dan kembali di hari yang sama tetap dihitung 1 malam. Lama sewa maksimal 10 hari.',
  },
  {
    title: 'Ambil dan kembalikan pukul 06.00 sampai 20.00',
    body: 'Toko tutup setelah pukul 20.00. Pengembalian lewat jam itu dikenai biaya sewa tambahan, jadi perhitungkan waktu perjalanan pulang.',
  },
  {
    title: 'Bayar DP 50% atau lunas saat memesan',
    body: 'Pembayaran lunas dilakukan saat pengambilan barang. Tanpa pembayaran DP, barang belum ditahan. Semua pesanan web tersedia pilihan DP 50% atau lunas.',
  },
  {
    title: 'Dilarang merokok di dalam tenda',
    body: 'Mohon menjaga barang sewaan. Segala kerusakan atau kehilangan barang ditanggung oleh penyewa.',
  },
  {
    title: 'Gas portable dan ponco sekali pakai dijual baru',
    body: 'Keduanya merupakan barang beli (bukan sewa), tidak dikalikan jumlah malam, dan tidak perlu dikembalikan.',
  },
] as const;

export function buildWhatsappUrl(phone: string, text?: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${normalized}${query}`;
}

export function buildTelUrl(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const normalized = digits.startsWith('0')
    ? `+62${digits.slice(1)}`
    : digits.startsWith('62')
      ? `+${digits}`
      : `+62${digits}`;
  return `tel:${normalized}`;
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat},${lng}`;
}
