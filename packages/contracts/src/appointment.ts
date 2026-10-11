import { z } from 'zod';
import { paginationQuerySchema } from './common.js';
import { localDateSchema } from './schedule.js';

export const APPOINTMENT_STATUSES = [
  'SCHEDULED',
  'CONFIRMED',
  'CHECKED_IN',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

const serviceIdsSchema = z
  .array(z.uuid())
  .min(1, 'Escolha ao menos um serviço.')
  .max(5, 'Escolha no máximo 5 serviços.')
  .refine((ids) => new Set(ids).size === ids.length, 'Serviço repetido.');

/** `serviceIds` chega em query string separada por vírgulas. */
const serviceIdsQuerySchema = z
  .string()
  .transform((value) => value.split(',').filter(Boolean))
  .pipe(serviceIdsSchema);

export const availabilityQuerySchema = z
  .object({
    vehicleId: z.uuid(),
    serviceIds: serviceIdsQuerySchema,
    date: localDateSchema,
  })
  .strict();
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

export const createAppointmentSchema = z
  .object({
    vehicleId: z.uuid(),
    serviceIds: serviceIdsSchema,
    startsAt: z.iso.datetime({ message: 'Horário inválido.' }),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();
export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const staffCreateAppointmentSchema = createAppointmentSchema
  .extend({
    customerId: z.uuid(),
    source: z.enum(['COUNTER', 'PHONE']).default('COUNTER'),
  })
  .strict();
export type StaffCreateAppointmentInput = z.infer<typeof staffCreateAppointmentSchema>;

export const cancelAppointmentSchema = z
  .object({ reason: z.string().trim().min(3).max(200).optional() })
  .strict();
export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;

export const staffAppointmentStatusSchema = z
  .object({
    status: z.enum(['CONFIRMED', 'CANCELLED', 'NO_SHOW']),
    reason: z.string().trim().min(3).max(200).optional(),
  })
  .strict()
  .refine((data) => data.status !== 'CANCELLED' || !!data.reason, {
    message: 'Informe o motivo do cancelamento.',
    path: ['reason'],
  });
export type StaffAppointmentStatusInput = z.infer<typeof staffAppointmentStatusSchema>;

export const listMyAppointmentsQuerySchema = paginationQuerySchema
  .extend({ scope: z.enum(['upcoming', 'past', 'all']).default('upcoming') })
  .strict();
export type ListMyAppointmentsQuery = z.infer<typeof listMyAppointmentsQuerySchema>;

export const staffAgendaQuerySchema = z
  .object({ date: localDateSchema, bayId: z.uuid().optional() })
  .strict();
export type StaffAgendaQuery = z.infer<typeof staffAgendaQuerySchema>;

export const rescheduleAppointmentSchema = z
  .object({ startsAt: z.iso.datetime({ message: 'Horário inválido.' }) })
  .strict();
export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;
