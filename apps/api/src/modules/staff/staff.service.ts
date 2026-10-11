import type {
  CreateStaffInput,
  ListStaffQuery,
  StaffRole,
  UpdateStaffInput,
} from '@autocenter/contracts';
import type { Prisma, PrismaClient, User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { AppError } from '../../shared/errors/AppError.js';
import { recordAudit } from '../../shared/audit.js';
import { pageArgs, toPaginated } from '../../shared/pagination.js';

export interface StaffServiceDeps {
  prisma: PrismaClient;
  bcryptCost: number;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: User['role'];
  active: boolean;
  createdAt: Date;
}

const STAFF_ROLES: StaffRole[] = ['ADMIN', 'ATENDENTE', 'TECNICO'];

function toMember(user: User): StaffMember {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  };
}

export function createStaffService({ prisma, bcryptCost }: StaffServiceDeps) {
  async function assertNotLastAdmin(tx: Prisma.TransactionClient, userId: string) {
    const otherAdmins = await tx.user.count({
      where: { role: 'ADMIN', active: true, deletedAt: null, id: { not: userId } },
    });
    if (otherAdmins === 0) {
      throw new AppError('Não é possível remover o último administrador ativo.', 409, 'LAST_ADMIN');
    }
  }

  async function list(query: ListStaffQuery) {
    const where: Prisma.UserWhereInput = {
      role: query.role ?? { in: STAFF_ROLES },
      deletedAt: null,
      ...(query.active === undefined ? {} : { active: query.active }),
    };
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.user.count({ where }),
    ]);
    return toPaginated(rows.map(toMember), total, query);
  }

  async function create(input: CreateStaffInput, actorId: string | null): Promise<StaffMember> {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw new AppError('Este e-mail já está em uso.', 409, 'EMAIL_IN_USE');

    const passwordHash = await bcrypt.hash(input.password, bcryptCost);
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone: input.phone,
          passwordHash,
          role: input.role,
        },
      });
      await recordAudit(tx, {
        actorId,
        action: 'STAFF_CREATED',
        entityType: 'User',
        entityId: user.id,
        after: { role: user.role, email: user.email },
      });
      return toMember(user);
    });
  }

  async function update(
    id: string,
    input: UpdateStaffInput,
    actorId: string,
    ip?: string,
  ): Promise<StaffMember> {
    return prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id } });
      if (!current || current.deletedAt || !STAFF_ROLES.includes(current.role as StaffRole)) {
        throw new AppError('Membro da equipe não encontrado.', 404, 'NOT_FOUND');
      }

      const losesAdmin =
        current.role === 'ADMIN' &&
        current.active &&
        ((input.role !== undefined && input.role !== 'ADMIN') || input.active === false);
      if (losesAdmin) await assertNotLastAdmin(tx, id);

      const securityChange =
        (input.role !== undefined && input.role !== current.role) ||
        (input.active !== undefined && input.active !== current.active);

      const updated = await tx.user.update({
        where: { id },
        data: {
          name: input.name,
          phone: input.phone,
          role: input.role,
          active: input.active,
          // Mudança de papel ou desativação encerra as sessões atuais.
          ...(securityChange ? { tokenVersion: { increment: 1 } } : {}),
        },
      });

      if (securityChange) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await recordAudit(tx, {
          actorId,
          action:
            input.role !== undefined && input.role !== current.role
              ? 'ROLE_CHANGED'
              : 'STAFF_ACTIVE_CHANGED',
          entityType: 'User',
          entityId: id,
          before: { role: current.role, active: current.active },
          after: { role: updated.role, active: updated.active },
          ip,
        });
      }
      return toMember(updated);
    });
  }

  return { list, create, update };
}

export type StaffService = ReturnType<typeof createStaffService>;
