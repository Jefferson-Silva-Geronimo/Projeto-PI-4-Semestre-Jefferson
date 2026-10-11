import { z } from 'zod';
import { paginationQuerySchema } from './common.js';
import { emailSchema, passwordSchema, phoneSchema } from './auth.js';

export const STAFF_ROLES = ['ADMIN', 'ATENDENTE', 'TECNICO'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const idParamsSchema = z.object({ id: z.uuid('Identificador inválido.') }).strict();

export const createStaffSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: emailSchema,
    phone: phoneSchema.optional(),
    password: passwordSchema,
    role: z.enum(STAFF_ROLES),
  })
  .strict();
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: phoneSchema.optional(),
    role: z.enum(STAFF_ROLES).optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const listStaffQuerySchema = paginationQuerySchema
  .extend({
    role: z.enum(STAFF_ROLES).optional(),
    active: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict();
export type ListStaffQuery = z.infer<typeof listStaffQuerySchema>;
