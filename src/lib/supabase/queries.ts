import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/types/database';
import type {
  Basecamp,
  Category,
  CategorySlug,
  FulfillmentType,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentPlan,
  PaymentRecord,
  Product,
  ProductKind,
  ProductVariant,
  Profile,
  RentalPeriod,
} from '@/types/domain';
import { BASECAMP_PASIR_KOJA } from '@/lib/config/store';
import { CATEGORIES as STATIC_CATEGORIES, SEED_PRODUCTS } from '@/lib/data/catalog';
import { toJakartaIso } from '@/lib/rental/nights';

export interface StockShortage {
  variantId: string;
  productName: string;
  variantName: string;
  requested: number;
  available: number;
}

const STATIC_CAT_MAP = new Map(STATIC_CATEGORIES.map((c) => [c.slug as string, c]));
const STATIC_PROD_MAP = new Map(SEED_PRODUCTS.map((p) => [p.slug, p]));

const USE_STORAGE_BUCKET = process.env.NEXT_PUBLIC_USE_SUPABASE_STORAGE === 'true';

/**
 * Resolves product/variant photo path.
 * Uses local optimized `/img/products/<file>` assets by default until photos are uploaded
 * to the Supabase `product-images` bucket (`NEXT_PUBLIC_USE_SUPABASE_STORAGE=true`).
 */
export function resolveImagePath(dbPath: string | null | undefined, fallbackSlug?: string): string {
  if (!dbPath) {
    return fallbackSlug ? `/img/products/${fallbackSlug}.webp` : '/img/products/tenda-2p-sl.webp';
  }
  if (dbPath.startsWith('http://') || dbPath.startsWith('https://') || dbPath.startsWith('/')) {
    return dbPath;
  }
  if (USE_STORAGE_BUCKET && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/${dbPath}`;
  }
  const filename = dbPath.split('/').pop();
  return filename ? `/img/products/${filename}` : `/img/products/${fallbackSlug ?? 'tenda-2p-sl'}.webp`;
}

type ProductRow = Database['public']['Tables']['products']['Row'];
type VariantRow = Database['public']['Tables']['product_variants']['Row'];
type CategoryRow = Database['public']['Tables']['categories']['Row'];
type OrderRow = Database['public']['Tables']['orders']['Row'];
type OrderItemRow = Database['public']['Tables']['order_items']['Row'];
type PaymentRow = Database['public']['Tables']['payments']['Row'];

function mapProductRow(
  row: ProductRow,
  categorySlug: CategorySlug,
  variantRows: VariantRow[],
): Product {
  const meta = STATIC_PROD_MAP.get(row.slug);
  const includes = row.includes
    ? row.includes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const firstLine = (row.description ?? '').split('\n')[0]?.trim() ?? '';
  const shortSpec = meta?.shortSpec ?? (firstLine.length > 96 ? `${firstLine.slice(0, 93)}...` : firstLine);

  const variants: ProductVariant[] = [...variantRows]
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'id'))
    .map((v) => {
      const staticVar = meta?.variants.find((sv) => sv.name === v.name);
      return {
        id: v.id,
        productId: v.product_id,
        name: v.name,
        spec: staticVar?.spec,
        imagePath: v.image_path ? resolveImagePath(v.image_path, row.slug) : undefined,
        stock: v.stock,
        sortOrder: v.sort_order,
        isActive: v.is_active,
      };
    });

  return {
    id: row.id,
    slug: row.slug,
    categorySlug,
    name: row.name,
    kind: (row.kind === 'sale' ? 'sale' : 'rental') as ProductKind,
    price: row.price,
    compareAtPrice: row.compare_at_price,
    priceNote: row.price_note,
    shortSpec,
    description: row.description ?? '',
    includes,
    notes: row.notes,
    variantLabel: meta?.variantLabel ?? (variants.length > 1 ? 'Pilihan' : null),
    imagePath: resolveImagePath(row.image_path, row.slug),
    isActive: row.is_active,
    sortOrder: row.sort_order,
    variants,
  };
}

function mapOrderRow(
  row: OrderRow & {
    order_items?: OrderItemRow[] | null;
    payments?: PaymentRow | PaymentRow[] | null;
  },
): Order {
  const items: OrderItem[] = (row.order_items ?? []).map((i) => ({
    id: i.id,
    orderId: i.order_id,
    variantId: i.variant_id,
    productSlug: '',
    productName: i.product_name,
    variantName: i.variant_name,
    kind: (i.kind === 'sale' ? 'sale' : 'rental') as ProductKind,
    unitPrice: i.unit_price,
    quantity: i.quantity,
    nights: i.nights,
    lineTotal: i.line_total,
  }));

  const rawPayment = Array.isArray(row.payments) ? (row.payments[0] ?? null) : (row.payments ?? null);
  const paymentStatus: PaymentRecord['status'] =
    rawPayment?.status === 'pending' ||
    rawPayment?.status === 'succeeded' ||
    rawPayment?.status === 'failed' ||
    rawPayment?.status === 'expired'
      ? rawPayment.status
      : 'pending';
  const payment: PaymentRecord | null = rawPayment
    ? {
        id: rawPayment.id,
        orderId: rawPayment.order_id,
        provider: rawPayment.provider,
        method: rawPayment.method as PaymentMethod,
        amount: rawPayment.amount,
        status: paymentStatus,
        reference: rawPayment.reference,
        gatewayOrderId: rawPayment.gateway_order_id,
        qrUrl: rawPayment.qr_url,
        qrString: rawPayment.qr_string,
        acquirer: rawPayment.acquirer,
        expiresAt: rawPayment.expires_at,
        createdAt: rawPayment.created_at,
      }
    : null;

  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id,
    status: row.status as OrderStatus,
    fulfillment: row.fulfillment as FulfillmentType,
    basecampId: row.basecamp_id,
    pickupAt: row.pickup_at,
    returnAt: row.return_at,
    nights: row.nights,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    deliveryAddress: row.delivery_address,
    deliveryNotes: row.delivery_notes,
    deliveryLat: row.delivery_lat,
    deliveryLng: row.delivery_lng,
    deliveryDistanceKm: row.delivery_distance_km === null ? null : Number(row.delivery_distance_km),
    deliveryFee: row.delivery_fee,
    rentalSubtotal: row.rental_subtotal,
    saleSubtotal: row.sale_subtotal,
    total: row.total,
    paymentPlan: row.payment_plan as PaymentPlan,
    amountDueNow: row.amount_due_now,
    amountDueAtPickup: row.amount_due_at_pickup,
    termsAcceptedAt: row.terms_accepted_at,
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    items,
    payment,
  };
}

export async function fetchCatalog(
  supabase: SupabaseClient<Database>,
): Promise<{ categories: Category[]; products: Product[] }> {
  const [catRes, prodRes, varRes] = await Promise.all([
    supabase.from('categories').select('*').order('sort_order', { ascending: true }),
    supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('product_variants')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ]);

  if (catRes.error) throw new Error(`Gagal memuat kategori: ${catRes.error.message}`);
  if (prodRes.error) throw new Error(`Gagal memuat produk: ${prodRes.error.message}`);
  if (varRes.error) throw new Error(`Gagal memuat varian: ${varRes.error.message}`);

  const catSlugById = new Map<number, CategorySlug>();
  for (const c of catRes.data as CategoryRow[]) {
    catSlugById.set(c.id, c.slug as CategorySlug);
  }

  const variantsByProduct = new Map<string, VariantRow[]>();
  for (const v of varRes.data as VariantRow[]) {
    const list = variantsByProduct.get(v.product_id);
    if (list) list.push(v);
    else variantsByProduct.set(v.product_id, [v]);
  }

  const products: Product[] = (prodRes.data as ProductRow[])
    .map((row) => {
      const slug = catSlugById.get(row.category_id);
      if (!slug) return null;
      return mapProductRow(row, slug, variantsByProduct.get(row.id) ?? []);
    })
    .filter((p): p is Product => p !== null);

  const minPriceByCat = new Map<string, number>();
  for (const p of products) {
    const cur = minPriceByCat.get(p.categorySlug);
    if (cur === undefined || p.price < cur) {
      minPriceByCat.set(p.categorySlug, p.price);
    }
  }

  const categories: Category[] = (catRes.data as CategoryRow[]).map((c) => {
    const meta = STATIC_CAT_MAP.get(c.slug);
    return {
      id: c.id,
      slug: c.slug as CategorySlug,
      name: c.name,
      summary: meta?.summary ?? '',
      imagePath: meta?.imagePath ?? '/img/products/tenda-4p-dl-lwy4.webp',
      minPrice: minPriceByCat.get(c.slug) ?? meta?.minPrice ?? 0,
      sortOrder: c.sort_order,
    };
  });

  return { categories, products };
}

export async function fetchProductBySlug(
  supabase: SupabaseClient<Database>,
  slug: string,
): Promise<Product | null> {
  const { data: prod, error } = await supabase
    .from('products')
    .select('*, categories!inner(slug), product_variants(*)')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat detail barang: ${error.message}`);
  if (!prod) return null;

  const rawCat = prod.categories as { slug: string } | { slug: string }[];
  const catSlug = (Array.isArray(rawCat) ? rawCat[0]?.slug : rawCat?.slug) as CategorySlug;
  const activeVariants = ((prod.product_variants ?? []) as VariantRow[]).filter((v) => v.is_active);
  return mapProductRow(prod as ProductRow, catSlug, activeVariants);
}

export async function fetchBasecamp(
  supabase: SupabaseClient<Database>,
  slug = 'pasir-koja',
): Promise<Basecamp> {
  const { data, error } = await supabase
    .from('basecamps')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (error || !data) {
    return BASECAMP_PASIR_KOJA;
  }

  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    address: data.address,
    lat: data.lat,
    lng: data.lng,
    isActive: data.is_active,
  };
}

export async function fetchAvailabilityMap(
  supabase: SupabaseClient<Database>,
  fromIso: string,
  toIso: string,
): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc('get_availability', {
    p_from: fromIso,
    p_to: toIso,
  });

  if (error) {
    throw new Error(translateRpcError(error).message);
  }

  const map: Record<string, number> = {};
  for (const row of data ?? []) {
    map[row.variant_id] = row.available;
  }
  return map;
}

export function buildStockFallbackMap(products: Product[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const p of products) {
    for (const v of p.variants) {
      map[v.id] = v.stock;
    }
  }
  return map;
}

export async function fetchOrders(supabase: SupabaseClient<Database>): Promise<Order[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*), payments(*)')
    .order('created_at', { ascending: false });

  if (error) throw new Error(`Gagal memuat pesanan: ${error.message}`);

  return (data ?? []).map((row) =>
    mapOrderRow(
      row as OrderRow & {
        order_items?: OrderItemRow[] | null;
        payments?: PaymentRow | PaymentRow[] | null;
      },
    ),
  );
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchOrderById(
  supabase: SupabaseClient<Database>,
  orderId: string,
): Promise<Order | null> {
  if (!UUID_REGEX.test(orderId)) return null;

  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*), payments(*)')
    .eq('id', orderId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat detail pesanan: ${error.message}`);
  if (!data) return null;

  return mapOrderRow(
    data as OrderRow & {
      order_items?: OrderItemRow[] | null;
      payments?: PaymentRow | PaymentRow[] | null;
    },
  );
}

export async function fetchUserProfile(
  supabase: SupabaseClient<Database>,
  authUser: { id: string; email?: string; user_metadata?: Record<string, unknown> },
): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, phone, role, created_at')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    email: authUser.email ?? '',
    fullName: data.full_name,
    phone: data.phone ?? '',
    role: data.role === 'admin' ? 'admin' : 'customer',
    createdAt: data.created_at,
  };
}

export interface CreateOrderInput {
  period: RentalPeriod;
  fulfillment: FulfillmentType;
  basecampSlug?: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string | null;
  deliveryNotes?: string | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  paymentPlan: PaymentPlan;
  termsAccepted: boolean;
  items: Array<{ variantId: string; quantity: number }>;
}

export async function createOrderViaRpc(
  supabase: SupabaseClient<Database>,
  input: CreateOrderInput,
): Promise<
  | { ok: true; orderId: string }
  | { ok: false; error: string; shortages?: StockShortage[] }
> {
  const payload: Record<string, Json> = {
    pickup_at: toJakartaIso(input.period.pickupDate, input.period.pickupHour),
    return_at: toJakartaIso(input.period.returnDate, input.period.returnHour),
    fulfillment: input.fulfillment,
    basecamp_slug: input.basecampSlug ?? 'pasir-koja',
    delivery:
      input.fulfillment === 'delivery'
        ? {
            address: input.deliveryAddress ?? '',
            notes: input.deliveryNotes ?? null,
            lat: input.deliveryLat ?? null,
            lng: input.deliveryLng ?? null,
          }
        : null,
    customer: {
      name: input.customerName,
      phone: input.customerPhone,
    },
    payment_plan: input.paymentPlan,
    terms_accepted: input.termsAccepted,
    items: input.items.map((item) => ({
      variant_id: item.variantId,
      quantity: item.quantity,
    })),
  };

  const { data, error } = await supabase.rpc('create_order', { p_payload: payload });
  if (error || !data) {
    const parsed = translateRpcError(error);
    return {
      ok: false,
      error: parsed.message,
      shortages: parsed.shortages,
    };
  }

  return { ok: true, orderId: data };
}

export function translateRpcError(
  error: PostgrestError | null,
): { message: string; shortages?: StockShortage[] } {
  if (!error) return { message: 'Terjadi kesalahan saat memproses permintaan.' };
  const raw = error.message || '';

  if (raw.startsWith('INSUFFICIENT_STOCK')) {
    let shortages: StockShortage[] | undefined;
    if (error.details) {
      try {
        const parsed = JSON.parse(error.details) as Array<{
          variant_id: string;
          product_name: string;
          variant_name: string;
          requested: number;
          available: number;
        }>;
        if (Array.isArray(parsed)) {
          shortages = parsed.map((s) => ({
            variantId: s.variant_id,
            productName: s.product_name,
            variantName: s.variant_name,
            requested: s.requested,
            available: s.available,
          }));
        }
      } catch {
        // Ignore unparseable detail text.
      }
    }
    return {
      message: 'Stok sebagian barang tidak mencukupi untuk tanggal yang dipilih.',
      shortages,
    };
  }

  const colonIdx = raw.indexOf(': ');
  if (colonIdx > 0 && /^[A-Z_]+$/.test(raw.slice(0, colonIdx))) {
    return { message: raw.slice(colonIdx + 2) };
  }

  return { message: raw || 'Terjadi kesalahan pada server. Coba lagi.' };
}

export function translateAuthError(message: string): { text: string; field?: 'email' | 'password' } {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return { text: 'Email atau password salah.' };
  }
  if (lower.includes('email not confirmed')) {
    return {
      text: 'Email Anda belum dikonfirmasi. Buka tautan verifikasi yang kami kirim ke kotak masuk Anda.',
    };
  }
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return { text: 'Email ini sudah terdaftar. Silakan masuk.', field: 'email' };
  }
  if (lower.includes('password') && (lower.includes('at least') || lower.includes('weak') || lower.includes('short'))) {
    return { text: 'Password terlalu lemah. Gunakan minimal 8 karakter.', field: 'password' };
  }
  if (lower.includes('different from the old') || lower.includes('same password')) {
    return { text: 'Password baru harus berbeda dari password saat ini.', field: 'password' };
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return { text: 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.' };
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return { text: 'Format alamat email tidak valid.', field: 'email' };
  }
  return { text: message || 'Autentikasi gagal. Coba lagi.' };
}
