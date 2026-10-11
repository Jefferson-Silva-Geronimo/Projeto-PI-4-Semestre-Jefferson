import type { PrismaClient } from '@prisma/client';
import { DateTime } from 'luxon';
import type { SettingsService } from '../../config/settings.js';
import { weekdayIndex } from '../../shared/time.js';
import type { Actor } from '../scheduling/scheduling.service.js';

const WORK_ORDER_STATUSES = ['OPEN', 'AWAITING_APPROVAL', 'IN_PROGRESS', 'READY'] as const;

function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function createDashboardService({
  prisma,
  settings,
  now = () => new Date(),
}: {
  prisma: PrismaClient;
  settings: SettingsService;
  now?: () => Date;
}) {
  /** RF-GES-01 / B9: indicadores do painel; cada papel vê só o que lhe cabe. */
  async function get(actor: Actor) {
    const config = await settings.get();
    const isTech = actor.role === 'TECNICO';
    const isAdmin = actor.role === 'ADMIN';

    const dayBegin = DateTime.fromJSDate(now(), { zone: config.timezone }).startOf('day');
    const range = { gte: dayBegin.toJSDate(), lt: dayBegin.plus({ days: 1 }).toJSDate() };

    const woWhere = isTech ? { assignedToId: actor.id } : {};
    const grouped = await prisma.workOrder.groupBy({
      by: ['status'],
      where: { ...woWhere, status: { in: [...WORK_ORDER_STATUSES] } },
      _count: { _all: true },
    });
    const workOrdersByStatus = Object.fromEntries(
      WORK_ORDER_STATUSES.map((status) => [
        status,
        grouped.find((g) => g.status === status)?._count._all ?? 0,
      ]),
    );

    const oldestPending = await prisma.workOrderItem.findFirst({
      where: { approvalStatus: 'PENDING', workOrder: woWhere },
      orderBy: { approvalRequestedAt: 'asc' },
      select: { approvalRequestedAt: true },
    });
    const pendingApprovals = await prisma.workOrderItem.count({
      where: { approvalStatus: 'PENDING', workOrder: woWhere },
    });

    const base = {
      workOrdersByStatus,
      vehiclesInYard: Object.values(workOrdersByStatus).reduce((a, b) => a + b, 0),
      pendingApprovals: {
        count: pendingApprovals,
        oldestRequestedAt: oldestPending?.approvalRequestedAt ?? null,
      },
    };
    if (isTech) return base;

    const [upcoming, bays, hour, appointmentsToday, ordersAwaiting, lowStock] = await Promise.all([
      prisma.appointment.findMany({
        where: {
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
          startsAt: { gte: now() },
        },
        orderBy: { startsAt: 'asc' },
        take: 5,
        select: {
          id: true,
          startsAt: true,
          status: true,
          vehicle: { select: { plate: true, make: true, model: true } },
          customer: { select: { name: true } },
        },
      }),
      prisma.bay.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.businessHour.findUnique({ where: { weekday: weekdayIndex(dayBegin) } }),
      prisma.appointment.findMany({
        where: { startsAt: range, status: { notIn: ['CANCELLED', 'NO_SHOW'] } },
        select: { bayId: true, startsAt: true, endsAt: true },
      }),
      prisma.order.count({ where: { status: { in: ['CONFIRMED', 'PREPARING'] } } }),
      prisma.$queryRaw<{ id: string; name: string; stock: number; minStock: number }[]>`
        SELECT id, name, stock, "minStock" FROM products
        WHERE active = true AND stock <= "minStock"
        ORDER BY stock ASC, name ASC LIMIT 10`,
    ]);

    // Ocupação: minutos ocupados ÷ minutos de funcionamento do dia (sem almoço).
    const openMinutes =
      hour && hour.isOpen
        ? minutesOf(hour.closesAt) -
          minutesOf(hour.opensAt) -
          (hour.breakStartsAt && hour.breakEndsAt
            ? minutesOf(hour.breakEndsAt) - minutesOf(hour.breakStartsAt)
            : 0)
        : 0;
    const occupancy = bays.map((bay) => {
      const busy = appointmentsToday
        .filter((a) => a.bayId === bay.id)
        .reduce((sum, a) => sum + (a.endsAt.getTime() - a.startsAt.getTime()) / 60_000, 0);
      return {
        bayId: bay.id,
        name: bay.name,
        busyMinutes: Math.round(busy),
        openMinutes,
        ratio: openMinutes > 0 ? Math.min(busy / openMinutes, 1) : 0,
      };
    });

    const result = {
      ...base,
      upcomingAppointments: upcoming,
      occupancyToday: occupancy,
      ordersAwaiting,
      lowStock,
    };
    if (!isAdmin) return result;

    const payments = await prisma.payment.groupBy({
      by: ['method'],
      where: { status: 'APPROVED', paidAt: range },
      _sum: { amountInCents: true },
    });
    return {
      ...result,
      revenueToday: {
        totalInCents: payments.reduce((sum, p) => sum + (p._sum.amountInCents ?? 0), 0),
        byMethod: payments.map((p) => ({
          method: p.method,
          amountInCents: p._sum.amountInCents ?? 0,
        })),
      },
    };
  }

  return { get };
}

export type DashboardService = ReturnType<typeof createDashboardService>;
