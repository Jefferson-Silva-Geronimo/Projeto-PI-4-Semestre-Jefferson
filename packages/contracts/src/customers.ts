import { z } from 'zod';
import { emailSchema, phoneSchema } from './auth.js';
import { paginationQuerySchema } from './common.js';

/** RF-AUT-07: pré-cadastro de balcão; o titular pode reivindicar ao se cadastrar com o e-mail. */
export const createGuestCustomerSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    phone: phoneSchema,
    email: emailSchema.optional(),
  })
  .strict();
export type CreateGuestCustomerInput = z.infer<typeof createGuestCustomerSchema>;

export const searchCustomersQuerySchema = paginationQuerySchema
  .extend({
    /** Nome, telefone (dígitos) ou placa. */
    q: z.string().trim().min(2).max(60),
  })
  .strict();
export type SearchCustomersQuery = z.infer<typeof searchCustomersQuerySchema>;

export const updateReminderSchema = z.object({ status: z.enum(['DONE', 'DISMISSED']) }).strict();
export type UpdateReminderInput = z.infer<typeof updateReminderSchema>;

export const registerDeviceSchema = z
  .object({
    expoPushToken: z
      .string()
      .trim()
      .min(10)
      .max(200)
      .regex(/^(Expo|Exponent)PushToken\[.+\]$/, 'Token de push inválido.'),
    platform: z.enum(['android', 'ios']),
  })
  .strict();
export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;

export const deviceParamsSchema = z.object({ token: z.string().trim().min(10).max(200) }).strict();

export const auditLogsQuerySchema = paginationQuerySchema
  .extend({
    entityType: z.string().trim().min(1).max(60).optional(),
    entityId: z.string().trim().min(1).max(80).optional(),
    actorId: z.uuid().optional(),
  })
  .strict();
export type AuditLogsQuery = z.infer<typeof auditLogsQuerySchema>;
