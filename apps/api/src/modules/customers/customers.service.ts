import type {
  AuditLogsQuery,
  CreateGuestCustomerInput,
  RegisterDeviceInput,
  SearchCustomersQuery,
  UpdateReminderInput,
} from '@autocenter/contracts';
import type { Prisma, PrismaClient } from '@prisma/client';
import { recordAudit } from '../../shared/audit.js';
import { AppError } from '../../shared/errors/AppError.js';
import { pageArgs, toPaginated } from '../../shared/pagination.js';

const customerSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  isGuest: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export function createCustomersService({ prisma }: { prisma: PrismaClient }) {
  /** Busca da equipe por nome, telefone ou placa; nunca devolve hash ou dados de login. */
  async function search(query: SearchCustomersQuery) {
    const digits = query.q.replace(/\D/g, '');
    const plate = query.q.toUpperCase().replace(/-/g, '');

    const where: Prisma.UserWhereInput = {
      role: 'CLIENTE',
      deletedAt: null,
      OR: [
        { name: { contains: query.q, mode: 'insensitive' } },
        ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : []),
        ...(/^[A-Z0-9]{3,7}$/.test(plate)
          ? [{ vehicles: { some: { plate: { contains: plate }, archivedAt: null } } }]
          : []),
      ],
    };
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          ...customerSelect,
          vehicles: {
            where: { archivedAt: null },
            select: { id: true, plate: true, make: true, model: true },
          },
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.user.count({ where }),
    ]);
    return toPaginated(rows, total, query);
  }

  /** Técnicos ativos para atribuição de OS (atendente e admin). */
  async function technicians() {
    return prisma.user.findMany({
      where: { role: 'TECNICO', active: true, deletedAt: null },
      select: { id: true, name: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async function get(id: string) {
    const customer = await prisma.user.findFirst({
      where: { id, role: 'CLIENTE', deletedAt: null },
      select: {
        ...customerSelect,
        vehicles: { where: { archivedAt: null }, orderBy: { make: 'asc' } },
      },
    });
    if (!customer) throw new AppError('Cliente não encontrado.', 404, 'NOT_FOUND');
    return customer;
  }

  async function createGuest(input: CreateGuestCustomerInput, actorId: string) {
    if (input.email) {
      const existing = await prisma.user.findUnique({ where: { email: input.email } });
      if (existing) throw new AppError('Este e-mail já está em uso.', 409, 'EMAIL_IN_USE');
    }
    return prisma.$transaction(async (tx) => {
      const guest = await tx.user.create({
        data: {
          name: input.name,
          phone: input.phone,
          email: input.email,
          isGuest: true,
          role: 'CLIENTE',
        },
        select: customerSelect,
      });
      await recordAudit(tx, {
        actorId,
        action: 'GUEST_CUSTOMER_CREATED',
        entityType: 'User',
        entityId: guest.id,
      });
      return guest;
    });
  }

  // ----- lembretes de manutenção -----
  async function listReminders(userId: string) {
    return prisma.maintenanceReminder.findMany({
      where: { userId, status: { in: ['PENDING', 'SENT'] } },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      include: { vehicle: { select: { id: true, plate: true, make: true, model: true } } },
    });
  }

  async function updateReminder(userId: string, id: string, input: UpdateReminderInput) {
    const result = await prisma.maintenanceReminder.updateMany({
      where: { id, userId },
      data: { status: input.status },
    });
    if (result.count === 0) throw new AppError('Lembrete não encontrado.', 404, 'NOT_FOUND');
  }

  // ----- dispositivos de push -----
  async function registerDevice(userId: string, input: RegisterDeviceInput) {
    // Um token pertence a um único usuário: reassocia ao entrar em outra conta no aparelho.
    await prisma.deviceToken.upsert({
      where: { expoPushToken: input.expoPushToken },
      update: { userId, platform: input.platform, lastSeenAt: new Date() },
      create: { userId, expoPushToken: input.expoPushToken, platform: input.platform },
    });
  }

  async function removeDevice(userId: string, token: string) {
    await prisma.deviceToken.deleteMany({ where: { expoPushToken: token, userId } });
  }

  // ----- auditoria (somente leitura) -----
  async function auditLogs(query: AuditLogsQuery) {
    const where: Prisma.AuditLogWhereInput = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.auditLog.count({ where }),
    ]);
    return toPaginated(rows, total, query);
  }

  return {
    search,
    technicians,
    get,
    createGuest,
    listReminders,
    updateReminder,
    registerDevice,
    removeDevice,
    auditLogs,
  };
}

export type CustomersService = ReturnType<typeof createCustomersService>;
