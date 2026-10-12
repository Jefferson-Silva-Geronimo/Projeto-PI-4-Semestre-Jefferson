import { randomUUID } from 'node:crypto';
import type {
  AuthSession,
  AuthUser,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '@autocenter/contracts';
import type { Prisma, PrismaClient, User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import type { Logger } from 'pino';
import type { Env } from '../../config/env.js';
import type { EmailSender } from '../../integrations/email/email.js';
import { AppError } from '../../shared/errors/AppError.js';
import { generateOpaqueToken, hashToken } from '../../shared/security/tokens.js';

export interface RequestMeta {
  userAgent?: string;
  ip?: string;
}

export interface AuthServiceDeps {
  prisma: PrismaClient;
  env: Pick<
    Env,
    | 'JWT_SECRET'
    | 'JWT_ACCESS_EXPIRES_IN'
    | 'REFRESH_TOKEN_DAYS'
    | 'BCRYPT_COST'
    | 'TERMS_VERSION'
    | 'APP_RESET_URL'
    | 'PASSWORD_RESET_MODE'
  >;
  emailSender: EmailSender;
  logger: Logger;
  now?: () => Date;
}

const RESET_TOKEN_MINUTES = 30;
const FINAL_APPOINTMENT_STATUS = ['COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
const FINAL_WORK_ORDER_STATUS = ['DELIVERED', 'CANCELLED'] as const;

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isGuest: user.isGuest,
  };
}

export function createAuthService(deps: AuthServiceDeps) {
  const { prisma, env, emailSender, logger } = deps;
  const now = deps.now ?? (() => new Date());
  const secret = new TextEncoder().encode(env.JWT_SECRET);

  // Hash fictício: mantém o tempo de resposta do login parecido quando o e-mail não existe.
  const dummyHash = bcrypt.hashSync('senha-fictícia-para-tempo-constante', env.BCRYPT_COST);

  const invalidCredentials = () =>
    new AppError('E-mail ou senha incorretos.', 401, 'INVALID_CREDENTIALS');

  async function signAccessToken(user: Pick<User, 'id' | 'role' | 'tokenVersion'>) {
    return new SignJWT({ role: user.role, tv: user.tokenVersion })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime(env.JWT_ACCESS_EXPIRES_IN)
      .sign(secret);
  }

  async function issueSession(
    user: User,
    meta: RequestMeta,
    options: { familyId?: string; tx?: Prisma.TransactionClient } = {},
  ): Promise<AuthSession & { refreshTokenId: string }> {
    const client = options.tx ?? prisma;
    const refreshToken = generateOpaqueToken();
    const expiresAt = new Date(now().getTime() + env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000);

    const record = await client.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        familyId: options.familyId ?? randomUUID(),
        expiresAt,
        userAgent: meta.userAgent?.slice(0, 255),
        ip: meta.ip,
      },
    });

    return {
      accessToken: await signAccessToken(user),
      refreshToken,
      user: toAuthUser(user),
      refreshTokenId: record.id,
    };
  }

  function stripInternal({
    refreshTokenId: _id,
    ...session
  }: AuthSession & { refreshTokenId: string }) {
    return session;
  }

  async function revokeAllSessions(
    userId: string,
    tx: Prisma.TransactionClient | PrismaClient = prisma,
  ) {
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now() },
    });
  }

  async function register(input: RegisterInput, meta: RequestMeta): Promise<AuthSession> {
    const termsData = { termsAcceptedAt: now(), termsVersion: env.TERMS_VERSION };
    const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_COST);

    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing && !(existing.isGuest && !existing.passwordHash && !existing.deletedAt)) {
      throw new AppError('Este e-mail já está em uso.', 409, 'EMAIL_IN_USE');
    }

    try {
      // RF-AUT-07: pré-cadastro de balcão com o mesmo e-mail é reivindicado pelo titular.
      const user = existing
        ? await prisma.user.update({
            where: { id: existing.id },
            data: {
              name: input.name,
              phone: input.phone,
              passwordHash,
              isGuest: false,
              ...termsData,
            },
          })
        : await prisma.user.create({
            data: {
              name: input.name,
              email: input.email,
              phone: input.phone,
              passwordHash,
              ...termsData,
            },
          });
      return stripInternal(await issueSession(user, meta));
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: string }).code === 'P2002'
      ) {
        throw new AppError('Este e-mail já está em uso.', 409, 'EMAIL_IN_USE');
      }
      throw error;
    }
  }

  async function login(input: LoginInput, meta: RequestMeta): Promise<AuthSession> {
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    const hash = user?.passwordHash ?? dummyHash;
    const matches = await bcrypt.compare(input.password, hash);

    if (!user || !user.passwordHash || !matches || !user.active || user.deletedAt) {
      throw invalidCredentials();
    }
    return stripInternal(await issueSession(user, meta));
  }

  async function revokeFamily(familyId: string) {
    await prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: now() },
    });
  }

  async function refresh(refreshToken: string, meta: RequestMeta): Promise<AuthSession> {
    const record = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { user: true },
    });
    if (!record) throw new AppError('Sessão inválida.', 401, 'INVALID_REFRESH_TOKEN');

    if (record.revokedAt) {
      // Reutilização de token já rotacionado: revoga a família inteira.
      await revokeFamily(record.familyId);
      throw new AppError('Sessão inválida. Entre novamente.', 401, 'TOKEN_REUSED');
    }
    const { user } = record;
    if (record.expiresAt <= now() || !user.active || user.deletedAt) {
      throw new AppError('Sessão expirada.', 401, 'INVALID_REFRESH_TOKEN');
    }

    const session = await prisma.$transaction(async (tx) => {
      // Reivindicação atômica: só uma requisição consegue rotacionar este token.
      const claimed = await tx.refreshToken.updateMany({
        where: { id: record.id, revokedAt: null },
        data: { revokedAt: now() },
      });
      if (claimed.count !== 1) return null;
      const issued = await issueSession(user, meta, { familyId: record.familyId, tx });
      await tx.refreshToken.update({
        where: { id: record.id },
        data: { replacedById: issued.refreshTokenId },
      });
      return issued;
    });

    if (!session) {
      await revokeFamily(record.familyId);
      throw new AppError('Sessão inválida. Entre novamente.', 401, 'TOKEN_REUSED');
    }
    return stripInternal(session);
  }

  async function logout(refreshToken: string): Promise<void> {
    // Idempotente: token desconhecido não é erro.
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(refreshToken), revokedAt: null },
      data: { revokedAt: now() },
    });
  }

  async function logoutAll(userId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
      await revokeAllSessions(userId, tx);
    });
  }

  /** No modo `direct` devolve o token de uso único; no modo `email` ele só sai por e-mail (F1). */
  async function forgotPassword(email: string): Promise<{ resetToken?: string }> {
    const direct = env.PASSWORD_RESET_MODE === 'direct';
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active || user.deletedAt || !user.passwordHash) {
      if (direct) {
        throw new AppError('Não encontramos uma conta com este e-mail.', 404, 'EMAIL_NOT_FOUND');
      }
      return {};
    }

    const token = generateOpaqueToken();
    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now() },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(now().getTime() + RESET_TOKEN_MINUTES * 60 * 1000),
        },
      }),
    ]);

    if (direct) return { resetToken: token };

    const separator = env.APP_RESET_URL.includes('?') ? '&' : '?';
    const link = `${env.APP_RESET_URL}${separator}token=${encodeURIComponent(token)}`;
    // O token só sai por e-mail, nunca na resposta HTTP (F1).
    emailSender
      .send({
        to: email,
        subject: 'Redefinição de senha — AutoCenter',
        text:
          `Olá, ${user.name}.\n\nPara criar uma nova senha, abra o link abaixo em até ` +
          `${RESET_TOKEN_MINUTES} minutos:\n${link}\n\n` +
          'Se você não pediu a redefinição, ignore este e-mail.',
      })
      .catch((error: unknown) => {
        logger.error({ err: error }, 'Falha ao enviar e-mail de redefinição');
      });
    return {};
  }

  async function resetPassword(token: string, password: string): Promise<void> {
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record || record.usedAt || record.expiresAt <= now()) {
      throw new AppError('Link inválido ou expirado.', 400, 'INVALID_RESET_TOKEN');
    }

    const passwordHash = await bcrypt.hash(password, env.BCRYPT_COST);
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now() },
      });
      if (claimed.count !== 1) {
        throw new AppError('Link inválido ou expirado.', 400, 'INVALID_RESET_TOKEN');
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
      await revokeAllSessions(record.userId, tx);
    });
  }

  async function getProfile(userId: string): Promise<AuthUser> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('Usuário não encontrado.', 404, 'NOT_FOUND');
    return toAuthUser(user);
  }

  async function updateProfile(
    userId: string,
    input: UpdateProfileInput,
    meta: RequestMeta,
  ): Promise<{ user: AuthUser; session?: AuthSession }> {
    const current = await prisma.user.findUnique({ where: { id: userId } });
    if (!current) throw new AppError('Usuário não encontrado.', 404, 'NOT_FOUND');

    const data: Prisma.UserUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.phone !== undefined) data.phone = input.phone;

    if (input.newPassword) {
      const ok =
        !!current.passwordHash &&
        !!input.currentPassword &&
        (await bcrypt.compare(input.currentPassword, current.passwordHash));
      if (!ok) throw new AppError('Senha atual incorreta.', 400, 'INVALID_CURRENT_PASSWORD');
      data.passwordHash = await bcrypt.hash(input.newPassword, env.BCRYPT_COST);
      data.tokenVersion = { increment: 1 };
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.user.update({ where: { id: userId }, data });
      if (input.newPassword) await revokeAllSessions(userId, tx);
      return result;
    });

    if (input.newPassword) {
      const session = stripInternal(await issueSession(updated, meta));
      return { user: toAuthUser(updated), session };
    }
    return { user: toAuthUser(updated) };
  }

  /** RF-AUT-06: anonimiza a conta; mantém valores fiscais/financeiros. */
  async function deleteAccount(userId: string, password: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('Usuário não encontrado.', 404, 'NOT_FOUND');
    const ok = !!user.passwordHash && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) throw new AppError('Senha incorreta.', 400, 'INVALID_CURRENT_PASSWORD');

    const [openAppointments, openWorkOrders, openOrders] = await Promise.all([
      prisma.appointment.count({
        where: { customerId: userId, status: { notIn: [...FINAL_APPOINTMENT_STATUS] } },
      }),
      prisma.workOrder.count({
        where: { customerId: userId, status: { notIn: [...FINAL_WORK_ORDER_STATUS] } },
      }),
      prisma.order.count({
        where: {
          userId,
          status: { in: ['PENDING_PAYMENT', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
        },
      }),
    ]);
    if (openAppointments + openWorkOrders + openOrders > 0) {
      throw new AppError(
        'Conclua ou cancele agendamentos, ordens de serviço e pedidos em aberto antes de excluir a conta.',
        409,
        'ACCOUNT_HAS_OPEN_ACTIVITY',
      );
    }

    await prisma.$transaction(async (tx) => {
      const vehicles = await tx.vehicle.findMany({ where: { userId }, select: { id: true } });
      // Placas anonimizadas mantêm o formato exigido pelo CHECK do banco.
      for (const [index, vehicle] of vehicles.entries()) {
        await tx.vehicle.update({
          where: { id: vehicle.id },
          data: {
            plate: `XXX0X${String(index % 100).padStart(2, '0')}`,
            notes: null,
            archivedAt: now(),
          },
        });
      }
      await tx.refreshToken.deleteMany({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.deviceToken.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      await tx.user.update({
        where: { id: userId },
        data: {
          name: 'Usuário removido',
          email: null,
          phone: null,
          passwordHash: null,
          active: false,
          deletedAt: now(),
          tokenVersion: { increment: 1 },
        },
      });
    });
  }

  /** RF-AUT-06: exportação dos dados pessoais do titular. */
  async function exportData(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        vehicles: true,
        appointments: { include: { items: true } },
        customerOrders: { include: { items: true } },
        orders: { include: { items: true } },
        reminders: true,
      },
    });
    if (!user) throw new AppError('Usuário não encontrado.', 404, 'NOT_FOUND');
    const { passwordHash: _hash, tokenVersion: _tv, ...safe } = user;
    return { exportedAt: now().toISOString(), user: safe };
  }

  return {
    register,
    login,
    refresh,
    logout,
    logoutAll,
    forgotPassword,
    resetPassword,
    getProfile,
    updateProfile,
    deleteAccount,
    exportData,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
