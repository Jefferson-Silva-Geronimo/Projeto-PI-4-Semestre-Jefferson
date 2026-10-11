import { z } from 'zod';
import { FUEL_TYPES, VEHICLE_CATEGORIES } from './enums.js';

/** BR-22: antiga `AAA0000` ou Mercosul `AAA0A00`, salva em maiúsculas e sem hífen. */
export const PLATE_REGEX = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;

export const plateSchema = z
  .string()
  .trim()
  .toUpperCase()
  .transform((value) => value.replace(/-/g, ''))
  .pipe(z.string().regex(PLATE_REGEX, 'Placa inválida.'));

export const vehicleInputSchema = z
  .object({
    plate: plateSchema,
    make: z.string().trim().min(1).max(60),
    model: z.string().trim().min(1).max(60),
    year: z
      .number()
      .int()
      .min(1950)
      .max(new Date().getFullYear() + 1),
    color: z.string().trim().min(2).max(30),
    category: z.enum(VEHICLE_CATEGORIES),
    fuel: z.enum(FUEL_TYPES).optional(),
    odometerKm: z.number().int().min(0).optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();
export type VehicleInput = z.infer<typeof vehicleInputSchema>;

/** PATCH: todos os campos opcionais; redução de km exige justificativa (auditada). */
export const updateVehicleSchema = z
  .object({
    plate: plateSchema.optional(),
    make: z.string().trim().min(1).max(60).optional(),
    model: z.string().trim().min(1).max(60).optional(),
    year: z
      .number()
      .int()
      .min(1950)
      .max(new Date().getFullYear() + 1)
      .optional(),
    color: z.string().trim().min(2).max(30).optional(),
    category: z.enum(VEHICLE_CATEGORIES).optional(),
    fuel: z.enum(FUEL_TYPES).nullable().optional(),
    odometerKm: z.number().int().min(0).optional(),
    odometerCorrectionReason: z.string().trim().min(5).max(200).optional(),
    notes: z.string().trim().max(300).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;

export const staffVehicleQuerySchema = z.object({ plate: plateSchema }).strict();
