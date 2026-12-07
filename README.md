# Samudra Adventure

Web application for renting and buying camping and hiking gear at **Samudra Adventure** (Basecamp Pasir Koja, Bandung). Supports real-time nightly stock availability, rental period selection, map-based delivery fee estimation, **dynamic QRIS payments via Midtrans Core API**, and an admin dashboard.

## Key Features

- **Live Catalog & Availability:** 48 products (46 rental, 2 sale) and 63 variants across 6 categories with per-night stock checks (`get_availability` RPC) and row-locked double-booking prevention (`create_order` RPC).
- **Cart & Checkout:** Basecamp pickup or delivery (OpenStreetMap/Leaflet map picker, max 25 km radius, Haversine x 1.3 distance estimate), **50% deposit** or **full payment** plans, and a 15-minute stock hold.
- **QRIS Payments (Midtrans Core API):** Dynamic QRIS per order, database QR caching, QR download, direct status sync (`sync`), and idempotent `SHA-512` webhook verification that atomically decrements sale-item stock.
- **Authentication & Security:** Supabase Auth (email/password + PKCE `/auth/callback`), Next.js Middleware route protection, strict Row Level Security (RLS) on all tables, and no `service_role` key in frontend code.
- **Admin Panel (`/admin`):** Real-time incoming order feed (Supabase Realtime), status/fulfillment/date filters, order detail view, and per-variant price and stock editor with active-booking conflict warnings.
- **UI & Experience:** Light and dark themes, interactive animations (React Bits, GSAP, Lenis smooth scroll), and responsive layout starting from 360px width.

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Zustand, Zod, Leaflet
- **Backend:** Supabase (PostgreSQL, Auth, RLS, Realtime, Edge Functions / Deno)
- **Payment Gateway:** Midtrans Core API (QRIS)
- **Auth Email:** Custom SMTP (Brevo) via Supabase Auth

## Project Structure

```text
src/
  app/            # App Router pages (/, /shop, /cart, /checkout, /orders, /admin, /login, /register)
  components/     # UI, catalog, checkout map, auth, and React Bits components
  lib/            # Supabase helpers, rental/pricing/delivery logic, Zod schemas, Midtrans QRIS provider
  stores/         # Zustand stores (cart & theme)
  types/          # Domain and generated Supabase database types
supabase/
  migrations/     # 0001_schema.sql .. 0004_midtrans_qris.sql
  functions/      # Edge Functions: create-qris-payment & midtrans-webhook
  seed.sql        # Seed data (6 categories, 1 basecamp, 48 products, 63 variants)
public/img/       # Product photos, logos, hero, and auth imagery
```

## Running Locally

Prerequisites: **Node.js 20+** and a **Supabase** project.

1. Install dependencies:
   ```bash
   npm install
   ```
   *(On Windows PowerShell where `.ps1` execution is restricted, use `npm.cmd`.)*

2. Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<your-key>
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Run the production build locally |
| `npm run typecheck` | Run TypeScript type checks (`tsc --noEmit`) |
| `npm test` | Run rental, pricing, and delivery unit tests |

## Backend Setup (Supabase & Midtrans)

1. **Database:** Run migrations sequentially in `supabase/migrations/` (`0001_schema.sql` through `0004_midtrans_qris.sql`), then run `supabase/seed.sql`.
2. **Auth URLs:** In Supabase **Authentication -> URL Configuration**, set your **Site URL** and add `<origin>/auth/callback` to **Redirect URLs**.
3. **Edge Functions:** Deploy `create-qris-payment` and `midtrans-webhook` (with `verify_jwt: false`, since JWT verification and webhook signature validation run inside each function).
4. **Edge Function Secrets:** Add these under Supabase **Edge Functions -> Secrets**:
   - `MIDTRANS_SERVER_KEY` (permissions: `Core API: Write`, `Refund: None`)
   - `MIDTRANS_SIGNATURE_KEY` (from *Signature Secret Key* in the Midtrans dashboard)
   - `MIDTRANS_IS_PRODUCTION` (`false` for Sandbox, `true` for Production)
5. **Midtrans Webhook:** Set **Payment Notification URL** in the Midtrans dashboard to:
   ```text
   https://<project-ref>.supabase.co/functions/v1/midtrans-webhook
   ```
6. **Create an Admin Account:** Register normally via `/register` (default role is always `customer`), then promote the account in the Supabase SQL Editor:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE id = '<user-uuid>';
   ```

## Deploying to Vercel

1. Push the repository to GitHub (`.env.local` is already listed in `.gitignore`).
2. Import the repository in Vercel with **Root Directory** set to `./` and add the two environment variables (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
3. Attach a custom domain under **Settings -> Domains** (optional), then add the production URL and `/auth/callback` to **Supabase Auth -> URL Configuration**.

> **Note:** In Midtrans Sandbox mode, simulate QRIS scans and payments using https://simulator.sandbox.midtrans.com/ (**QRIS** menu). Update the default initial stock (`5` units per variant) via `/admin/products` before opening the store.
