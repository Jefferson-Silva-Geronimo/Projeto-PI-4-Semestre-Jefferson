import type {
  CreateBayInput,
  ScheduleExceptionInput,
  SetBusinessHoursInput,
  UpdateBayInput,
} from '@autocenter/contracts';
import type { PrismaClient } from '@prisma/client';
import { recordAudit } from '../../shared/audit.js';
import { AppError } from '../../shared/errors/AppError.js';

export function createScheduleConfigService({ prisma }: { prisma: PrismaClient }) {
  // ----- Boxes -----
  const listBays = () => prisma.bay.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });

  async function createBay(input: CreateBayInput) {
    return prisma.bay.create({ data: input });
  }

  async function updateBay(id: string, input: UpdateBayInput) {
    const bay = await prisma.bay.findUnique({ where: { id } });
    if (!bay) throw new AppError('Box não encontrado.', 404, 'NOT_FOUND');
    return prisma.bay.update({ where: { id }, data: input });
  }

  /** BR-21: com histórico, só inativar. */
  async function deleteBay(id: string) {
    const bay = await prisma.bay.findUnique({ where: { id } });
    if (!bay) throw new AppError('Box não encontrado.', 404, 'NOT_FOUND');
    const [appointments, workOrders] = await Promise.all([
      prisma.appointment.count({ where: { bayId: id } }),
      prisma.workOrder.count({ where: { bayId: id } }),
    ]);
    if (appointments + workOrders > 0) {
      throw new AppError(
        'O box possui histórico e não pode ser excluído. Inative-o.',
        409,
        'BAY_HAS_HISTORY',
      );
    }
    await prisma.bay.delete({ where: { id } });
  }

  // ----- Horários -----
  const listBusinessHours = () => prisma.businessHour.findMany({ orderBy: { weekday: 'asc' } });

  async function setBusinessHours(input: SetBusinessHoursInput, actorId: string, ip?: string) {
    await prisma.$transaction(async (tx) => {
      for (const hour of input.hours) {
        const data = {
          isOpen: hour.isOpen,
          opensAt: hour.opensAt,
          closesAt: hour.closesAt,
          breakStartsAt: hour.breakStartsAt ?? null,
          breakEndsAt: hour.breakEndsAt ?? null,
        };
        await tx.businessHour.upsert({
          where: { weekday: hour.weekday },
          update: data,
          create: { weekday: hour.weekday, ...data },
        });
      }
      await recordAudit(tx, {
        actorId,
        action: 'BUSINESS_HOURS_CHANGED',
        entityType: 'BusinessHour',
        entityId: 'business-hours',
        after: input.hours.map((h) => ({ ...h })),
        ip,
      });
    });
    return listBusinessHours();
  }

  // ----- Exceções -----
  async function listExceptions(range: { from?: string; to?: string }) {
    return prisma.scheduleException.findMany({
      where: {
        date: {
          ...(range.from ? { gte: new Date(`${range.from}T00:00:00Z`) } : {}),
          ...(range.to ? { lte: new Date(`${range.to}T00:00:00Z`) } : {}),
        },
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
  }

  async function createException(input: ScheduleExceptionInput) {
    if (input.bayId) {
      const bay = await prisma.bay.findUnique({ where: { id: input.bayId } });
      if (!bay) throw new AppError('Box não encontrado.', 404, 'NOT_FOUND');
    }
    return prisma.scheduleException.create({
      data: {
        date: new Date(`${input.date}T00:00:00Z`),
        bayId: input.bayId ?? null,
        closed: input.closed,
        opensAt: input.closed ? null : (input.opensAt ?? null),
        closesAt: input.closed ? null : (input.closesAt ?? null),
        reason: input.reason,
      },
    });
  }

  async function deleteException(id: string) {
    const found = await prisma.scheduleException.findUnique({ where: { id } });
    if (!found) throw new AppError('Exceção não encontrada.', 404, 'NOT_FOUND');
    await prisma.scheduleException.delete({ where: { id } });
  }

  return {
    listBays,
    createBay,
    updateBay,
    deleteBay,
    listBusinessHours,
    setBusinessHours,
    listExceptions,
    createException,
    deleteException,
  };
}

export type ScheduleConfigService = ReturnType<typeof createScheduleConfigService>;
