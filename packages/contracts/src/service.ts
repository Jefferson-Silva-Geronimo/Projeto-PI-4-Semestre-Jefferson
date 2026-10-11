import { z } from 'zod';
import { paginationQuerySchema } from './common.js';
import { BAY_TYPES, SERVICE_CATEGORIES, VEHICLE_CATEGORIES } from './enums.js';

/** Imagens entram por URL pública (sem upload/storage). Só http(s). */
export const imageUrlSchema = z
  .url('Informe uma URL de imagem válida.')
  .max(500)
  .refine((value) => /^https?:\/\//i.test(value), 'A URL deve começar com http:// ou https://.');

export const servicePriceInputSchema = z
  .object({
    vehicleCategory: z.enum(VEHICLE_CATEGORIES),
    priceInCents: z.number().int().min(1).max(100_000_00),
    durationMinutes: z
      .number()
      .int()
      .min(15)
      .max(600)
      .refine((value) => value % 15 === 0, 'A duração deve ser múltipla de 15 minutos.'),
  })
  .strict();

export const servicePricesSchema = z
  .array(servicePriceInputSchema)
  .min(1, 'Informe ao menos um preço.')
  .refine(
    (prices) => new Set(prices.map((p) => p.vehicleCategory)).size === prices.length,
    'Categoria de veículo repetida na tabela de preços.',
  );

const serviceBase = {
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(1).max(500),
  includes: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  category: z.enum(SERVICE_CATEGORIES),
  bayType: z.enum(BAY_TYPES),
  warrantyDays: z.number().int().min(0).max(3650).default(0),
  reminderDays: z.number().int().min(1).max(3650).nullable().optional(),
  reminderKm: z.number().int().min(1).max(200_000).nullable().optional(),
  imageUrl: imageUrlSchema.nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
};

export const createServiceSchema = z
  .object({ ...serviceBase, prices: servicePricesSchema })
  .strict();
export type CreateServiceInput = z.infer<typeof createServiceSchema>;

export const updateServiceSchema = z
  .object({
    name: serviceBase.name.optional(),
    description: serviceBase.description.optional(),
    includes: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
    category: serviceBase.category.optional(),
    bayType: serviceBase.bayType.optional(),
    warrantyDays: z.number().int().min(0).max(3650).optional(),
    reminderDays: serviceBase.reminderDays,
    reminderKm: serviceBase.reminderKm,
    imageUrl: serviceBase.imageUrl,
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;

export const setServicePricesSchema = z.object({ prices: servicePricesSchema }).strict();
export type SetServicePricesInput = z.infer<typeof setServicePricesSchema>;

export const setActiveSchema = z.object({ active: z.boolean() }).strict();

export const listServicesQuerySchema = paginationQuerySchema
  .extend({
    category: z.enum(SERVICE_CATEGORIES).optional(),
    vehicleCategory: z.enum(VEHICLE_CATEGORIES).optional(),
    search: z.string().trim().min(1).max(60).optional(),
  })
  .strict();
export type ListServicesQuery = z.infer<typeof listServicesQuerySchema>;

export const serviceDetailQuerySchema = z
  .object({ vehicleCategory: z.enum(VEHICLE_CATEGORIES).optional() })
  .strict();
export type ServiceDetailQuery = z.infer<typeof serviceDetailQuerySchema>;
