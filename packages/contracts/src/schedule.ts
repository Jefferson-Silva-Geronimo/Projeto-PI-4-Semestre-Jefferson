import { z } from 'zod';
import { BAY_TYPES } from './enums.js';

/** `HH:mm` de 00:00 a 23:59. */
export const timeOfDaySchema = z
  .string()
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Horário inválido. Use HH:mm.');

/** Data local `YYYY-MM-DD`. */
export const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida. Use AAAA-MM-DD.')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Data inválida.');

export const createBaySchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    type: z.enum(BAY_TYPES),
    active: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(1000).default(0),
  })
  .strict();
export type CreateBayInput = z.infer<typeof createBaySchema>;

export const updateBaySchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    type: z.enum(BAY_TYPES).optional(),
    active: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });
export type UpdateBayInput = z.infer<typeof updateBaySchema>;

const minutes = (value: string): number => {
  const [h, m] = value.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

export const businessHourSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    isOpen: z.boolean(),
    opensAt: timeOfDaySchema,
    closesAt: timeOfDaySchema,
    breakStartsAt: timeOfDaySchema.nullable().optional(),
    breakEndsAt: timeOfDaySchema.nullable().optional(),
  })
  .strict()
  .superRefine((hour, ctx) => {
    if (!hour.isOpen) return;
    if (minutes(hour.opensAt) >= minutes(hour.closesAt)) {
      ctx.addIssue({
        code: 'custom',
        path: ['closesAt'],
        message: 'Fechamento deve ser depois da abertura.',
      });
    }
    const hasStart = !!hour.breakStartsAt;
    const hasEnd = !!hour.breakEndsAt;
    if (hasStart !== hasEnd) {
      ctx.addIssue({
        code: 'custom',
        path: ['breakEndsAt'],
        message: 'Informe início e fim do intervalo.',
      });
    } else if (hour.breakStartsAt && hour.breakEndsAt) {
      const start = minutes(hour.breakStartsAt);
      const end = minutes(hour.breakEndsAt);
      if (start >= end || start <= minutes(hour.opensAt) || end >= minutes(hour.closesAt)) {
        ctx.addIssue({
          code: 'custom',
          path: ['breakStartsAt'],
          message: 'Intervalo fora do expediente.',
        });
      }
    }
  });
export type BusinessHourInput = z.infer<typeof businessHourSchema>;

export const setBusinessHoursSchema = z
  .object({ hours: z.array(businessHourSchema).min(1).max(7) })
  .strict()
  .refine(
    ({ hours }) => new Set(hours.map((h) => h.weekday)).size === hours.length,
    'Dia da semana repetido.',
  );
export type SetBusinessHoursInput = z.infer<typeof setBusinessHoursSchema>;

export const scheduleExceptionSchema = z
  .object({
    date: localDateSchema,
    bayId: z.uuid().nullable().optional(),
    closed: z.boolean().default(true),
    opensAt: timeOfDaySchema.nullable().optional(),
    closesAt: timeOfDaySchema.nullable().optional(),
    reason: z.string().trim().min(3).max(200),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.closed) return;
    if (!value.opensAt || !value.closesAt || minutes(value.opensAt) >= minutes(value.closesAt)) {
      ctx.addIssue({
        code: 'custom',
        path: ['opensAt'],
        message: 'Informe abertura e fechamento válidos para o horário especial.',
      });
    }
  });
export type ScheduleExceptionInput = z.infer<typeof scheduleExceptionSchema>;

export const listScheduleExceptionsQuerySchema = z
  .object({ from: localDateSchema.optional(), to: localDateSchema.optional() })
  .strict();

/** Configurações editáveis (B13); todos os campos opcionais no PUT. */
export const settingsSchema = z
  .object({
    slotStepMinutes: z.number().int().min(15).max(120),
    bufferMinutes: z.number().int().min(0).max(120),
    leadTimeMinutes: z
      .number()
      .int()
      .min(0)
      .max(24 * 60),
    bookingHorizonDays: z.number().int().min(1).max(365),
    cancelWindowHours: z.number().int().min(0).max(72),
    noShowGraceMinutes: z.number().int().min(5).max(240),
    maxActiveAppointments: z.number().int().min(1).max(50),
    orderTtlMinutes: z
      .number()
      .int()
      .min(5)
      .max(24 * 60),
    maxDiscountPercentAttendant: z.number().int().min(0).max(100),
    approvalReminderMinutes: z.number().int().min(1).max(240),
    timezone: z.string().min(3).max(60),
    storePhone: z.string().trim().max(30).nullable(),
  })
  .strict();
export type Settings = z.infer<typeof settingsSchema>;

export const updateSettingsSchema = settingsSchema
  .partial()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Informe ao menos uma configuração.',
  });
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
