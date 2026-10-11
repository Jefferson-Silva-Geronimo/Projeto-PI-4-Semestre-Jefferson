import type { PrismaClient } from '@prisma/client';
import { DateTime } from 'luxon';
import type { SettingsService } from '../../config/settings.js';

export interface ReportRange {
  from?: string;
  to?: string;
}

export interface Report {
  /** Título curto, usado como nome do arquivo CSV. */
  name: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number | null>[];
}

const BOM = String.fromCharCode(0xfeff);

/** Escapa para CSV com `;` (Excel pt-BR) e BOM, para acentos corretos. */
export function toCsv(report: Report): string {
  const escape = (value: string | number | null) => {
    const text = value === null ? '' : String(value);
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = report.columns.map((c) => escape(c.label)).join(';');
  const lines = report.rows.map((row) =>
    report.columns.map((c) => escape(row[c.key] ?? null)).join(';'),
  );
  return `${BOM}${[header, ...lines].join('\r\n')}\r\n`;
}

export function createReportsService({
  prisma,
  settings,
  now = () => new Date(),
}: {
  prisma: PrismaClient;
  settings: SettingsService;
  now?: () => Date;
}) {
  /** Intervalo [from, to] em dias locais → instantes UTC [início, fim). Padrão: últimos 30 dias. */
  async function resolveRange(range: ReportRange) {
    const config = await settings.get();
    const zone = config.timezone;
    const today = DateTime.fromJSDate(now(), { zone }).startOf('day');
    const to = range.to ? DateTime.fromISO(range.to, { zone }).startOf('day') : today;
    const from = range.from
      ? DateTime.fromISO(range.from, { zone }).startOf('day')
      : to.minus({ days: 29 });
    return {
      zone,
      start: from.toUTC().toJSDate(),
      end: to.plus({ days: 1 }).toUTC().toJSDate(),
    };
  }

  const reais = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

  async function revenue(range: ReportRange): Promise<Report> {
    const { zone, start, end } = await resolveRange(range);
    const rows = await prisma.$queryRaw<
      { day: string; origin: string; method: string | null; total: number; count: number }[]
    >`
      SELECT to_char(("paidAt" AT TIME ZONE 'UTC') AT TIME ZONE ${zone}, 'YYYY-MM-DD') AS day,
             CASE WHEN "orderId" IS NOT NULL THEN 'Loja' ELSE 'Ordem de serviço' END AS origin,
             method::text AS method,
             SUM("amountInCents")::int AS total,
             COUNT(*)::int AS count
      FROM payments
      WHERE status = 'APPROVED' AND "paidAt" >= ${start} AND "paidAt" < ${end}
      GROUP BY 1, 2, 3
      ORDER BY 1, 2, 3`;
    return {
      name: 'faturamento',
      columns: [
        { key: 'day', label: 'Dia' },
        { key: 'origin', label: 'Origem' },
        { key: 'method', label: 'Forma de pagamento' },
        { key: 'count', label: 'Pagamentos' },
        { key: 'total', label: 'Total (R$)' },
      ],
      rows: rows.map((r) => ({ ...r, total: reais(r.total) })),
    };
  }

  async function noShow(range: ReportRange): Promise<Report> {
    const { start, end } = await resolveRange(range);
    const grouped = await prisma.appointment.groupBy({
      by: ['status'],
      where: { startsAt: { gte: start, lt: end } },
      _count: { _all: true },
    });
    const count = (status: string) => grouped.find((g) => g.status === status)?._count._all ?? 0;
    const late = await prisma.appointment.count({
      where: { startsAt: { gte: start, lt: end }, lateCancellation: true },
    });
    const noShows = count('NO_SHOW');
    const total = grouped.reduce((sum, g) => sum + g._count._all, 0);
    return {
      name: 'no-show',
      columns: [
        { key: 'total', label: 'Agendamentos' },
        { key: 'completed', label: 'Concluídos' },
        { key: 'cancelled', label: 'Cancelados' },
        { key: 'lateCancellations', label: 'Cancelamentos tardios' },
        { key: 'noShow', label: 'Não compareceram' },
        { key: 'rate', label: 'Taxa de no-show' },
      ],
      rows: [
        {
          total,
          completed: count('COMPLETED'),
          cancelled: count('CANCELLED'),
          lateCancellations: late,
          noShow: noShows,
          rate: total > 0 ? `${((noShows / total) * 100).toFixed(1).replace('.', ',')}%` : '0%',
        },
      ],
    };
  }

  async function technicians(range: ReportRange): Promise<Report> {
    const { start, end } = await resolveRange(range);
    const grouped = await prisma.workOrder.groupBy({
      by: ['assignedToId'],
      where: { status: 'DELIVERED', deliveredAt: { gte: start, lt: end } },
      _count: { _all: true },
      _sum: { totalInCents: true },
    });
    const users = await prisma.user.findMany({
      where: { id: { in: grouped.flatMap((g) => (g.assignedToId ? [g.assignedToId] : [])) } },
      select: { id: true, name: true },
    });
    const names = new Map(users.map((u) => [u.id, u.name]));
    return {
      name: 'tecnicos',
      columns: [
        { key: 'technician', label: 'Técnico' },
        { key: 'orders', label: 'OS entregues' },
        { key: 'total', label: 'Valor (R$)' },
      ],
      rows: grouped.map((g) => ({
        technician: g.assignedToId ? (names.get(g.assignedToId) ?? 'Removido') : 'Sem técnico',
        orders: g._count._all,
        total: reais(g._sum.totalInCents ?? 0),
      })),
    };
  }

  async function products(range: ReportRange): Promise<Report> {
    const { start, end } = await resolveRange(range);
    const rows = await prisma.$queryRaw<{ name: string; quantity: number; total: number }[]>`
      SELECT name, SUM(quantity)::int AS quantity, SUM(total)::int AS total FROM (
        SELECT oi."productName" AS name, oi.quantity, oi."subtotalInCents" AS total
        FROM order_items oi JOIN orders o ON o.id = oi."orderId"
        WHERE o.status IN ('CONFIRMED','PREPARING','READY_FOR_PICKUP','COMPLETED')
          AND o."createdAt" >= ${start} AND o."createdAt" < ${end}
        UNION ALL
        SELECT wi.description AS name, wi.quantity, wi."subtotalInCents" AS total
        FROM work_order_items wi JOIN work_orders w ON w.id = wi."workOrderId"
        WHERE wi.kind = 'PART' AND wi."approvalStatus" IN ('NOT_REQUIRED','APPROVED')
          AND w.status = 'DELIVERED' AND w."deliveredAt" >= ${start} AND w."deliveredAt" < ${end}
      ) sold
      GROUP BY name
      ORDER BY quantity DESC, name ASC
      LIMIT 100`;
    return {
      name: 'produtos',
      columns: [
        { key: 'name', label: 'Produto' },
        { key: 'quantity', label: 'Quantidade' },
        { key: 'total', label: 'Total (R$)' },
      ],
      rows: rows.map((r) => ({ ...r, total: reais(r.total) })),
    };
  }

  return { revenue, noShow, technicians, products };
}

export type ReportsService = ReturnType<typeof createReportsService>;
