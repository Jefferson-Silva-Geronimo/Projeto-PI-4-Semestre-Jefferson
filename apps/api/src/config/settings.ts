import type { Settings, UpdateSettingsInput } from '@autocenter/contracts';
import { Prisma, type PrismaClient } from '@prisma/client';
import { recordAudit } from '../shared/audit.js';

/** Valores padrão (B13); o admin ajusta pela API e o que não foi salvo cai aqui. */
export const DEFAULT_SETTINGS: Settings = {
  slotStepMinutes: 30,
  bufferMinutes: 10,
  leadTimeMinutes: 60,
  bookingHorizonDays: 30,
  cancelWindowHours: 2,
  noShowGraceMinutes: 30,
  maxActiveAppointments: 5,
  orderTtlMinutes: 30,
  maxDiscountPercentAttendant: 10,
  approvalReminderMinutes: 15,
  timezone: 'America/Sao_Paulo',
  storePhone: null,
};

type Client = PrismaClient | Prisma.TransactionClient;

export function createSettingsService({ prisma }: { prisma: PrismaClient }) {
  async function get(client: Client = prisma): Promise<Settings> {
    const rows = await client.setting.findMany();
    const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      if (row.key in DEFAULT_SETTINGS) merged[row.key] = row.value;
    }
    return merged as unknown as Settings;
  }

  async function update(
    input: UpdateSettingsInput,
    actorId: string,
    ip?: string,
  ): Promise<Settings> {
    return prisma.$transaction(async (tx) => {
      const before = await get(tx);
      for (const [key, value] of Object.entries(input)) {
        if (value === undefined) continue;
        const json = value === null ? Prisma.JsonNull : (value as Prisma.InputJsonValue);
        await tx.setting.upsert({
          where: { key },
          update: { value: json, updatedById: actorId },
          create: { key, value: json, updatedById: actorId },
        });
      }
      const after = await get(tx);
      await recordAudit(tx, {
        actorId,
        action: 'SETTINGS_CHANGED',
        entityType: 'Setting',
        entityId: 'settings',
        before: before as unknown as Prisma.InputJsonValue,
        after: after as unknown as Prisma.InputJsonValue,
        ip,
      });
      return after;
    });
  }

  return { get, update };
}

export type SettingsService = ReturnType<typeof createSettingsService>;
