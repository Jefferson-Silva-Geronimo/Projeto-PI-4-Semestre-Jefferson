import type { UpdateVehicleInput, VehicleInput } from '@autocenter/contracts';
import type { Prisma, PrismaClient, Vehicle } from '@prisma/client';
import { recordAudit } from '../../shared/audit.js';
import { AppError } from '../../shared/errors/AppError.js';

const OPEN_APPOINTMENT = ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'] as const;
const OPEN_WORK_ORDER = ['OPEN', 'AWAITING_APPROVAL', 'IN_PROGRESS', 'READY'] as const;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002'
  );
}

export function createVehiclesService({ prisma }: { prisma: PrismaClient }) {
  const plateTaken = () =>
    new AppError('Você já cadastrou um veículo com essa placa.', 409, 'PLATE_ALREADY_REGISTERED');

  /** Posse: o veículo precisa ser do usuário (nunca revela existência de outro dono). */
  async function findOwned(userId: string, id: string): Promise<Vehicle> {
    const vehicle = await prisma.vehicle.findFirst({ where: { id, userId } });
    if (!vehicle) throw new AppError('Veículo não encontrado.', 404, 'NOT_FOUND');
    return vehicle;
  }

  async function flagSharedPlate(
    tx: Prisma.TransactionClient,
    plate: string,
    userId: string,
    vehicleId: string,
  ) {
    // RF-VEI-03: sinaliza para a equipe sem expor dados do outro cliente.
    const other = await tx.vehicle.count({
      where: { plate, userId: { not: userId }, archivedAt: null },
    });
    if (other > 0) {
      await recordAudit(tx, {
        actorId: userId,
        action: 'VEHICLE_PLATE_SHARED',
        entityType: 'Vehicle',
        entityId: vehicleId,
        after: { plate },
      });
    }
  }

  async function create(userId: string, input: VehicleInput, actorId: string = userId) {
    try {
      return await prisma.$transaction(async (tx) => {
        const vehicle = await tx.vehicle.create({ data: { ...input, userId } });
        await flagSharedPlate(tx, vehicle.plate, userId, vehicle.id);
        if (actorId !== userId) {
          await recordAudit(tx, {
            actorId,
            action: 'VEHICLE_CREATED_BY_STAFF',
            entityType: 'Vehicle',
            entityId: vehicle.id,
          });
        }
        return vehicle;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw plateTaken();
      throw error;
    }
  }

  async function list(userId: string) {
    return prisma.vehicle.findMany({
      where: { userId, archivedAt: null },
      orderBy: [{ make: 'asc' }, { model: 'asc' }, { id: 'asc' }],
    });
  }

  async function get(userId: string, id: string) {
    return findOwned(userId, id);
  }

  async function update(userId: string, id: string, input: UpdateVehicleInput) {
    const current = await findOwned(userId, id);
    const { odometerCorrectionReason, ...fields } = input;

    const decreasing =
      fields.odometerKm !== undefined &&
      current.odometerKm !== null &&
      fields.odometerKm < current.odometerKm;
    if (decreasing && !odometerCorrectionReason) {
      throw new AppError(
        'A quilometragem não pode diminuir sem uma justificativa.',
        400,
        'ODOMETER_DECREASE',
      );
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const updated = await tx.vehicle.update({ where: { id }, data: fields });
        if (decreasing) {
          await recordAudit(tx, {
            actorId: userId,
            action: 'ODOMETER_CORRECTED',
            entityType: 'Vehicle',
            entityId: id,
            before: { odometerKm: current.odometerKm },
            after: { odometerKm: updated.odometerKm },
            reason: odometerCorrectionReason,
          });
        }
        if (fields.plate && fields.plate !== current.plate) {
          await flagSharedPlate(tx, updated.plate, userId, id);
        }
        return updated;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw plateTaken();
      throw error;
    }
  }

  /** RF-VEI-05: bloqueia com atividade em aberto; com histórico apenas arquiva. */
  async function remove(userId: string, id: string): Promise<{ archived: boolean }> {
    await findOwned(userId, id);

    const [openAppointments, openWorkOrders, appointments, workOrders] = await Promise.all([
      prisma.appointment.count({
        where: { vehicleId: id, status: { in: [...OPEN_APPOINTMENT] } },
      }),
      prisma.workOrder.count({ where: { vehicleId: id, status: { in: [...OPEN_WORK_ORDER] } } }),
      prisma.appointment.count({ where: { vehicleId: id } }),
      prisma.workOrder.count({ where: { vehicleId: id } }),
    ]);

    if (openAppointments + openWorkOrders > 0) {
      throw new AppError(
        'O veículo tem agendamento ou ordem de serviço em aberto.',
        409,
        'VEHICLE_HAS_OPEN_ACTIVITY',
      );
    }

    if (appointments + workOrders > 0) {
      await prisma.vehicle.update({ where: { id }, data: { archivedAt: new Date() } });
      return { archived: true };
    }
    await prisma.vehicle.delete({ where: { id } });
    return { archived: false };
  }

  /** RF-VEI-06: histórico por veículo (OS, itens, garantias vigentes). */
  async function history(userId: string, id: string) {
    await findOwned(userId, id);
    const now = new Date();
    const workOrders = await prisma.workOrder.findMany({
      where: { vehicleId: id, customerId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        number: true,
        status: true,
        odometerKm: true,
        totalInCents: true,
        deliveredAt: true,
        warrantyUntil: true,
        items: {
          where: { approvalStatus: { in: ['NOT_REQUIRED', 'APPROVED'] } },
          select: {
            kind: true,
            description: true,
            quantity: true,
            subtotalInCents: true,
            warrantyDays: true,
          },
        },
      },
    });
    return {
      workOrders,
      activeWarranties: workOrders.filter((wo) => wo.warrantyUntil && wo.warrantyUntil > now)
        .length,
    };
  }

  /** Busca da equipe por placa (A/M); inclui o dono para o atendimento. */
  async function searchByPlate(plate: string) {
    return prisma.vehicle.findMany({
      where: { plate, archivedAt: null },
      include: { user: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  return { create, list, get, update, remove, history, searchByPlate };
}

export type VehiclesService = ReturnType<typeof createVehiclesService>;
