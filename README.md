# Samudra Adventure

Aplikasi web penyewaan dan penjualan perlengkapan kemping/hiking untuk **Samudra Adventure** (Basecamp Pasir Koja, Bandung). Mendukung pengecekan ketersediaan stok per malam secara real-time, pemilihan periode sewa, estimasi ongkir berbasis peta, pembayaran **QRIS dinamis via Midtrans Core API**, serta panel admin.

## Fitur Utama

- **Katalog & Ketersediaan Live:** 48 produk (46 sewa, 2 beli) dan 63 varian dalam 6 kategori dengan cek stok per malam (`get_availability` RPC) dan pencegahan double-booking via row lock (`create_order` RPC).
- **Keranjang & Checkout:** Pilih ambil di basecamp atau antar (peta OpenStreetMap/Leaflet, radius maks. 25 km, estimasi jarak Haversine x 1,3), opsi bayar **DP 50%** atau **lunas**, serta *hold* stok 15 menit.
- **Pembayaran QRIS (Midtrans Core API):** Kode QRIS dinamis per pesanan, cache QR di database, unduh QR, cek status langsung (`sync`), dan verifikasi webhook `SHA-512` idempoten yang otomatis mengurangi stok barang beli.
- **Autentikasi & Keamanan:** Supabase Auth (email/password + PKCE `/auth/callback`), proteksi rute via Next.js Middleware, Row Level Security (RLS) ketat di semua tabel, dan tanpa `service_role` key di kode frontend.
- **Panel Admin (`/admin`):** Daftar pesanan masuk real-time (Supabase Realtime), filter status/cara terima/tanggal, detail pesanan, serta editor harga & stok per varian dengan peringatan bentrok booking aktif.
- **Antarmuka:** Mode terang & gelap, animasi interaktif (React Bits, GSAP, Lenis smooth scroll), dan responsif mulai lebar 360px.

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Zustand, Zod, Leaflet
- **Backend:** Supabase (PostgreSQL, Auth, RLS, Realtime, Edge Functions / Deno)
- **Payment Gateway:** Midtrans Core API (QRIS)
- **Email Auth:** Custom SMTP (Brevo) via Supabase Auth

## Struktur Proyek

```text
src/
  app/            # Halaman App Router (/, /shop, /cart, /checkout, /orders, /admin, /login, /register)
  components/     # Komponen UI, katalog, peta checkout, auth, dan React Bits
  lib/            # Helper Supabase, kalkulasi sewa/harga/ongkir, validasi Zod, provider Midtrans QRIS
  stores/         # Zustand store (keranjang & tema)
  types/          # Tipe domain & database Supabase
supabase/
  migrations/     # 0001_schema.sql .. 0004_midtrans_qris.sql
  functions/      # Edge Functions: create-qris-payment & midtrans-webhook
  seed.sql        # Data awal (6 kategori, 1 basecamp, 48 produk, 63 varian)
public/img/       # Aset gambar produk, logo, hero, dan halaman auth
```

## Menjalankan Secara Lokal

Prasyarat: **Node.js 20+** dan akun proyek **Supabase**.

1. Install dependensi:
   ```bash
   npm install
   ```
   *(Di Windows PowerShell jika eksekusi `.ps1` diblokir, gunakan `npm.cmd`.)*

2. Salin `.env.example` menjadi `.env.local` lalu isi kredensial proyek Supabase Anda:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<your-key>
   ```

3. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
   Buka http://localhost:3000.

### Perintah yang Tersedia

| Perintah | Keterangan |
| :--- | :--- |
| `npm run dev` | Menjalankan dev server Next.js |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build produksi |
| `npm run typecheck` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm test` | Menjalankan unit test aturan sewa, harga, dan ongkir |

## Setup Backend (Supabase & Midtrans)

1. **Database:** Jalankan migrasi berurutan di `supabase/migrations/` (`0001_schema.sql` hingga `0004_midtrans_qris.sql`), lalu jalankan `supabase/seed.sql`.
2. **Auth URL:** Di Supabase **Authentication -> URL Configuration**, atur **Site URL** dan tambahkan `<origin>/auth/callback` ke **Redirect URLs**.
3. **Edge Functions:** Deploy `create-qris-payment` dan `midtrans-webhook` (dengan `verify_jwt: false`, karena autentikasi JWT & verifikasi signature dilakukan di dalam masing-masing function).
4. **Edge Function Secrets:** Tambahkan di Supabase **Edge Functions -> Secrets**:
   - `MIDTRANS_SERVER_KEY` (izin `Core API: Write`, `Refund: None`)
   - `MIDTRANS_SIGNATURE_KEY` (dari *Signature Secret Key* di dashboard Midtrans)
   - `MIDTRANS_IS_PRODUCTION` (`false` untuk Sandbox, `true` untuk Production)
5. **Webhook Midtrans:** Isi **Payment Notification URL** di dashboard Midtrans dengan:
   ```text
   https://<project-ref>.supabase.co/functions/v1/midtrans-webhook
   ```
6. **Buat Akun Admin:** Daftar akun biasa lewat `/register` (default role selalu `customer`), lalu promosikan lewat SQL Editor Supabase:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE id = '<uuid-user>';
   ```

## Deploy ke Vercel

1. Push repository ke GitHub (`.env.local` sudah masuk `.gitignore`).
2. Import repository di Vercel dengan **Root Directory** `./` dan tambahkan 2 environment variable (`NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
3. Pasang domain kustom di **Settings -> Domains** (opsional) lalu tambahkan URL produksi + `/auth/callback` ke **Supabase Auth -> URL Configuration**.

> **Catatan:** Untuk mode Sandbox Midtrans, simulasi scan & bayar QRIS dilakukan melalui https://simulator.sandbox.midtrans.com/ (menu **QRIS**). Perbarui stok awal varian (default `5`) melalui `/admin/products` sebelum toko dibuka.
