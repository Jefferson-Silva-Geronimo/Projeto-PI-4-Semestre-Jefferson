import { z } from 'zod';
import { paginationQuerySchema } from './common.js';
import { imageUrlSchema } from './service.js';

export const PRODUCT_CATEGORIES = [
  'OLEO',
  'ADITIVO',
  'LIMPEZA',
  'ACESSORIOS',
  'PNEUS',
  'BATERIAS',
  'ILUMINACAO',
  'FILTROS',
  'FREIOS',
  'OUTROS',
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const MAX_CART_QUANTITY = 99;

const fitmentSchema = z
  .object({
    make: z.string().trim().min(1).max(60),
    model: z.string().trim().min(1).max(60).nullable().optional(),
    yearFrom: z.number().int().min(1950).max(2100).nullable().optional(),
    yearTo: z.number().int().min(1950).max(2100).nullable().optional(),
  })
  .strict();

const productFields = {
  sku: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/, 'SKU aceita letras, números, ponto, hífen e sublinhado.'),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(1).max(1000),
  brand: z.string().trim().min(1).max(60).nullable().optional(),
  category: z.enum(PRODUCT_CATEGORIES).default('OUTROS'),
  priceInCents: z.number().int().min(1).max(100_000_00),
  costInCents: z.number().int().min(0).max(100_000_00).nullable().optional(),
  minStock: z.number().int().min(0).max(100_000).default(0),
  imageUrl: imageUrlSchema.nullable().optional(),
  fitments: z.array(fitmentSchema).max(50).optional(),
};

export const createProductSchema = z
  .object({ ...productFields, stock: z.number().int().min(0).max(100_000).default(0) })
  .strict();
export type CreateProductInput = z.infer<typeof createProductSchema>;

export const updateProductSchema = z
  .object({
    sku: productFields.sku.optional(),
    name: productFields.name.optional(),
    description: productFields.description.optional(),
    brand: productFields.brand,
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    priceInCents: productFields.priceInCents.optional(),
    costInCents: productFields.costInCents,
    minStock: z.number().int().min(0).max(100_000).optional(),
    imageUrl: productFields.imageUrl,
    fitments: productFields.fitments,
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const stockMovementSchema = z
  .object({
    reason: z.enum(['PURCHASE', 'ADJUSTMENT', 'LOSS']),
    /** Entrada/ajuste positivo soma; perda subtrai. Ajuste aceita sinal. */
    quantity: z
      .number()
      .int()
      .min(-100_000)
      .max(100_000)
      .refine((v) => v !== 0, 'Informe a quantidade.'),
    note: z.string().trim().min(3).max(200),
  })
  .strict()
  .refine((data) => data.reason !== 'PURCHASE' || data.quantity > 0, {
    message: 'Entrada de compra deve ser positiva.',
    path: ['quantity'],
  })
  .refine((data) => data.reason !== 'LOSS' || data.quantity > 0, {
    message: 'Informe a quantidade perdida como número positivo.',
    path: ['quantity'],
  });
export type StockMovementInput = z.infer<typeof stockMovementSchema>;

export const listProductsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().min(1).max(60).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    brand: z.string().trim().min(1).max(60).optional(),
    /** "Serve no meu carro": filtra por compatibilidade com o veículo. */
    vehicleId: z.uuid().optional(),
  })
  .strict();
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;

export const adminListProductsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().min(1).max(60).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    active: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    maxStock: z.coerce.number().int().min(0).optional(),
  })
  .strict();
export type AdminListProductsQuery = z.infer<typeof adminListProductsQuerySchema>;

export const addCartItemSchema = z
  .object({
    productId: z.uuid(),
    quantity: z.number().int().min(1).max(MAX_CART_QUANTITY),
  })
  .strict();
export type AddCartItemInput = z.infer<typeof addCartItemSchema>;

export const updateCartItemSchema = z
  .object({ quantity: z.number().int().min(1).max(MAX_CART_QUANTITY) })
  .strict();
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;

export const cartItemParamsSchema = z.object({ itemId: z.uuid() }).strict();

export const listOrdersQuerySchema = paginationQuerySchema
  .extend({ status: z.enum(ORDER_STATUSES).optional() })
  .strict();
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;

export const staffOrderStatusSchema = z
  .object({
    status: z.enum(['PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'CANCELLED']),
    reason: z.string().trim().min(3).max(200).optional(),
  })
  .strict()
  .refine((data) => data.status !== 'CANCELLED' || !!data.reason, {
    message: 'Informe o motivo do cancelamento.',
    path: ['reason'],
  });
export type StaffOrderStatusInput = z.infer<typeof staffOrderStatusSchema>;
