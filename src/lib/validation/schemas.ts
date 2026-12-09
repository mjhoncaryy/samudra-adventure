import { z } from 'zod';

const INDONESIAN_MOBILE_REGEX = /^(\+62|62|0)8[0-9]{7,12}$/;

export function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-()]/g, '').trim();
}

export const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine((val) => INDONESIAN_MOBILE_REGEX.test(val), {
    message: 'Nomor HP harus nomor Indonesia aktif, diawali 08 atau +62.',
  });

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email wajib diisi.')
    .email('Format email tidak valid.'),
  password: z
    .string()
    .min(8, 'Password minimal 8 karakter.'),
});

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(100, 'Nama lengkap maksimal 100 karakter.'),
  phone: phoneSchema,
  email: z
    .string()
    .trim()
    .min(1, 'Email wajib diisi.')
    .email('Format email tidak valid.'),
  password: z
    .string()
    .min(8, 'Password minimal 8 karakter.'),
});

export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(100, 'Nama lengkap maksimal 100 karakter.'),
  phone: phoneSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().optional(),
    newPassword: z.string().min(8, 'Password baru minimal 8 karakter.'),
    confirmPassword: z.string().min(1, 'Konfirmasi password baru wajib diisi.'),
    requireCurrent: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.requireCurrent && (!data.currentPassword || data.currentPassword.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['currentPassword'],
        message: 'Password saat ini wajib diisi.',
      });
    }
    if (data.requireCurrent && data.currentPassword && data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['newPassword'],
        message: 'Password baru harus berbeda dari password saat ini.',
      });
    }
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Konfirmasi password tidak cocok.',
      });
    }
  });

export const checkoutSchema = z
  .object({
    fulfillment: z.enum(['pickup', 'delivery']),
    customerName: z
      .string()
      .trim()
      .min(2, 'Nama lengkap wajib diisi (minimal 2 karakter).')
      .max(100, 'Nama lengkap terlalu panjang.'),
    customerPhone: phoneSchema,
    deliveryAddress: z.string().trim().optional(),
    deliveryNotes: z.string().trim().max(240, 'Catatan maksimal 240 karakter.').optional(),
    deliveryLat: z.number().finite().nullable(),
    deliveryLng: z.number().finite().nullable(),
    paymentPlan: z.enum(['full', 'deposit']),
    termsAccepted: z.literal(true, {
      errorMap: () => ({ message: 'Anda harus menyetujui aturan sewa sebelum memesan.' }),
    }),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillment === 'delivery') {
      if (!data.deliveryAddress || data.deliveryAddress.length < 8) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['deliveryAddress'],
          message: 'Alamat pengantaran wajib diisi dengan lengkap (minimal 8 karakter).',
        });
      }
      if (data.deliveryLat === null || data.deliveryLng === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['deliveryLat'],
          message: 'Tandai titik pengantaran pada peta terlebih dahulu.',
        });
      }
    }
  });

export const adminStockSchema = z.object({
  stock: z
    .number({ invalid_type_error: 'Stok harus berupa angka bulat.' })
    .int('Stok harus berupa angka bulat.')
    .min(0, 'Stok harus antara 0 sampai 999.')
    .max(999, 'Stok harus antara 0 sampai 999.'),
});

export const adminPriceSchema = z
  .object({
    price: z
      .number({ invalid_type_error: 'Harga harus berupa angka bulat rupiah.' })
      .int('Harga harus berupa angka bulat rupiah.')
      .min(1, 'Harga harus lebih besar dari Rp 0.'),
    compareAtPrice: z
      .number({ invalid_type_error: 'Harga coret harus berupa angka bulat rupiah.' })
      .int('Harga coret harus berupa angka bulat rupiah.')
      .min(1, 'Harga coret harus lebih besar dari Rp 0.')
      .nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.compareAtPrice !== null && data.compareAtPrice <= data.price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['compareAtPrice'],
        message: `Harga coret harus lebih besar dari harga saat ini (Rp ${data.price.toLocaleString('id-ID')}), atau kosongkan.`,
      });
    }
  });

export function isSafeNextPath(next: string | null | undefined): next is string {
  if (!next) return false;
  return next.startsWith('/') && !next.startsWith('//') && !next.includes('\\');
}
