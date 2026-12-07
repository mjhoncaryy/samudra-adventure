export type UserRole = 'customer' | 'admin';

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: UserRole;
  createdAt: string;
}

export type CategorySlug =
  | 'tenda'
  | 'pelengkap'
  | 'penerangan'
  | 'hiking-gear'
  | 'alat-masak'
  | 'hiburan';

export interface Category {
  id: number;
  slug: CategorySlug;
  name: string;
  summary: string;
  imagePath: string;
  minPrice: number;
  sortOrder: number;
}

export type ProductKind = 'rental' | 'sale';

export interface ProductVariant {
  id: string;
  productId: string;
  name: string;
  spec?: string;
  imagePath?: string;
  stock: number;
  sortOrder: number;
  isActive: boolean;
}

export interface Product {
  id: string;
  slug: string;
  categorySlug: CategorySlug;
  name: string;
  kind: ProductKind;
  price: number;
  compareAtPrice: number | null;
  priceNote: string | null;
  shortSpec: string;
  description: string;
  includes: string[];
  notes: string | null;
  variantLabel: string | null;
  imagePath: string;
  isActive: boolean;
  sortOrder: number;
  variants: ProductVariant[];
}

export interface Basecamp {
  id: number;
  slug: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  isActive: boolean;
}

export type OrderStatus = 'pending_payment' | 'paid' | 'expired' | 'cancelled';
export type FulfillmentType = 'pickup' | 'delivery';
export type PaymentPlan = 'full' | 'deposit';
export type PaymentMethod = 'bank_transfer' | 'qris' | 'ewallet';

export interface OrderItem {
  id: string;
  orderId: string;
  variantId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  kind: ProductKind;
  unitPrice: number;
  quantity: number;
  nights: number;
  lineTotal: number;
}

export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'expired';

export interface PaymentRecord {
  id: string;
  orderId: string;
  provider: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  reference: string;
  gatewayOrderId?: string | null;
  qrUrl?: string | null;
  qrString?: string | null;
  acquirer?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  fulfillment: FulfillmentType;
  basecampId: number;
  pickupAt: string;
  returnAt: string;
  nights: number;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string | null;
  deliveryNotes: string | null;
  deliveryLat: number | null;
  deliveryLng: number | null;
  deliveryDistanceKm: number | null;
  deliveryFee: number;
  rentalSubtotal: number;
  saleSubtotal: number;
  total: number;
  paymentPlan: PaymentPlan;
  amountDueNow: number;
  amountDueAtPickup: number;
  termsAcceptedAt: string;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  items: OrderItem[];
  payment: PaymentRecord | null;
  isExample?: boolean;
}

export interface RentalPeriod {
  pickupDate: string; // YYYY-MM-DD (Asia/Jakarta)
  pickupHour: number; // 6..20
  returnDate: string; // YYYY-MM-DD (Asia/Jakarta)
  returnHour: number; // 6..20
}

export interface CartLine {
  variantId: string;
  quantity: number;
}
