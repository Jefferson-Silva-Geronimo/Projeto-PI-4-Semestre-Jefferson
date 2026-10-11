import { z } from 'zod';
import { paginationQuerySchema } from './common.js';
import { imageUrlSchema } from './service.js';

export const WORK_ORDER_STATUSES = [
  'OPEN',
  'AWAITING_APPROVAL',
  'IN_PROGRESS',
  'READY',
  'DELIVERED',
  'CANCELLED',
] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

/** Regiões do veículo para o checklist de avarias (lista, não só desenho). */
export const VEHICLE_REGIONS = [
  'FRONT_BUMPER',
  'REAR_BUMPER',
  'HOOD',
  'ROOF',
  'TRUNK',
  'DOOR_FRONT_LEFT',
  'DOOR_FRONT_RIGHT',
  'DOOR_REAR_LEFT',
  'DOOR_REAR_RIGHT',
  'FENDER_LEFT',
  'FENDER_RIGHT',
  'WINDSHIELD',
  'REAR_WINDOW',
  'MIRRORS',
  'WHEELS',
  'INTERIOR',
  'OTHER',
] as const;
export type VehicleRegion = (typeof VEHICLE_REGIONS)[number];

export const DAMAGE_CONDITIONS = ['SCRATCHED', 'DENTED', 'BROKEN', 'OTHER'] as const;

export const damageSchema = z
  .object({
    region: z.enum(VEHICLE_REGIONS),
    condition: z.enum(DAMAGE_CONDITIONS),
    description: z.string().trim().max(200).optional(),
  })
  .strict();
export type Damage = z.infer<typeof damageSchema>;

export const FUEL_LEVELS = [0, 25, 50, 75, 100] as const;

const checkInFields = {
  odometerKm: z.number().int().min(0).max(2_000_000).optional(),
  fuelLevel: z
    .number()
    .refine((v) => (FUEL_LEVELS as readonly number[]).includes(v), 'Nível de combustível inválido.')
    .optional(),
  belongings: z.string().trim().max(300).optional(),
  checkInNotes: z.string().trim().max(500).optional(),
  damages: z.array(damageSchema).max(30).optional(),
};

export const checkInSchema = z.object(checkInFields).strict();
export type CheckInInput = z.infer<typeof checkInSchema>;

export const walkInSchema = z
  .object({
    customerId: z.uuid(),
    vehicleId: z.uuid(),
    serviceIds: z.array(z.uuid()).min(1).max(5),
    notes: z.string().trim().max(300).optional(),
    ...checkInFields,
  })
  .strict();
export type WalkInInput = z.infer<typeof walkInSchema>;

export const patchWorkOrderSchema = z
  .object({
    ...checkInFields,
    assignedToId: z.uuid().nullable().optional(),
    bayId: z.uuid().nullable().optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });
export type PatchWorkOrderInput = z.infer<typeof patchWorkOrderSchema>;

const approvalFlag = { requiresApproval: z.boolean().default(false) };

export const addItemSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('SERVICE'), serviceId: z.uuid(), ...approvalFlag }).strict(),
  z
    .object({
      kind: z.literal('PART'),
      productId: z.uuid(),
      quantity: z.number().int().min(1).max(99),
      ...approvalFlag,
    })
    .strict(),
  z
    .object({
      kind: z.literal('FEE'),
      description: z.string().trim().min(2).max(160),
      unitPriceInCents: z.number().int().min(1).max(10_000_000),
      quantity: z.number().int().min(1).max(99).default(1),
      ...approvalFlag,
    })
    .strict(),
  z
    .object({
      kind: z.literal('DISCOUNT'),
      description: z.string().trim().min(2).max(160),
      amountInCents: z.number().int().min(1).max(10_000_000),
      reason: z.string().trim().min(5, 'Informe o motivo do desconto.').max(200),
    })
    .strict(),
]);
export type AddItemInput = z.infer<typeof addItemSchema>;

export const itemParamsSchema = z.object({ id: z.uuid(), itemId: z.uuid() }).strict();

export const approvalDecisionSchema = z
  .object({ decision: z.enum(['APPROVE', 'REJECT']) })
  .strict();
export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;

export const manualApprovalSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    channel: z.enum(['PHONE', 'COUNTER']),
    note: z.string().trim().min(3, 'Informe uma observação.').max(200),
  })
  .strict();
export type ManualApprovalInput = z.infer<typeof manualApprovalSchema>;

export const workOrderActionSchema = z
  .object({
    action: z.enum(['start', 'ready', 'deliver', 'cancel', 'rework']),
    reason: z.string().trim().min(3).max(200).optional(),
    /** Só ADMIN: entrega com saldo devedor, com motivo (auditado). */
    allowBalanceDue: z.boolean().optional(),
  })
  .strict()
  .refine((data) => data.action !== 'cancel' || !!data.reason, {
    message: 'Informe o motivo do cancelamento.',
    path: ['reason'],
  })
  .refine((data) => !data.allowBalanceDue || !!data.reason, {
    message: 'Informe o motivo para entregar com saldo devedor.',
    path: ['reason'],
  });
export type WorkOrderActionInput = z.infer<typeof workOrderActionSchema>;

export const PAYMENT_METHODS = ['PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'CASH', 'OTHER'] as const;

export const manualPaymentSchema = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    amountInCents: z.number().int().min(1).max(100_000_000),
    receivedInCents: z.number().int().min(1).max(100_000_000).optional(),
    note: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((data) => data.receivedInCents === undefined || data.method === 'CASH', {
    message: 'Troco só existe em dinheiro.',
    path: ['receivedInCents'],
  })
  .refine(
    (data) => data.receivedInCents === undefined || data.receivedInCents >= data.amountInCents,
    {
      message: 'O valor recebido não pode ser menor que o valor pago.',
      path: ['receivedInCents'],
    },
  );
export type ManualPaymentInput = z.infer<typeof manualPaymentSchema>;

export const paymentParamsSchema = z.object({ id: z.uuid(), paymentId: z.uuid() }).strict();

export const refundSchema = z.object({ reason: z.string().trim().min(5).max(200) }).strict();

export const PHOTO_STAGES = ['CHECK_IN', 'DAMAGE', 'PROGRESS', 'CHECK_OUT'] as const;

/** Fotos entram por link (sem upload/storage); a legenda é o texto alternativo (A11Y-10). */
export const addPhotoSchema = z
  .object({
    stage: z.enum(PHOTO_STAGES),
    url: imageUrlSchema,
    caption: z.string().trim().min(3, 'A legenda é obrigatória.').max(200),
  })
  .strict();
export type AddPhotoInput = z.infer<typeof addPhotoSchema>;

export const photoParamsSchema = z.object({ id: z.uuid(), photoId: z.uuid() }).strict();

export const listWorkOrdersQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(WORK_ORDER_STATUSES).optional(),
    assignedToId: z.uuid().optional(),
  })
  .strict();
export type ListWorkOrdersQuery = z.infer<typeof listWorkOrdersQuerySchema>;

export const walkInQueueQuerySchema = z.object({}).strict();
