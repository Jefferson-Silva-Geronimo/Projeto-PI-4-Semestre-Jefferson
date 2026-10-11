import type { UserRole } from '@autocenter/contracts';
import type { RequestHandler } from 'express';
import { jwtVerify } from 'jose';
import type { PrismaClient } from '@prisma/client';
import { AppError } from '../shared/errors/AppError.js';

export interface AuthMiddlewareDeps {
  prisma: PrismaClient;
  jwtSecret: string;
}

/** Valida o access token e confere usuário ativo e `tokenVersion` a cada requisição (F7). */
export function createAuthenticate({ prisma, jwtSecret }: AuthMiddlewareDeps): RequestHandler {
  const key = new TextEncoder().encode(jwtSecret);

  return async (req, _res, next) => {
    const header = req.header('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    if (!token) throw new AppError('Autenticação necessária.', 401, 'UNAUTHORIZED');

    let payload;
    try {
      ({ payload } = await jwtVerify(token, key, { algorithms: ['HS256'] }));
    } catch (error) {
      const expired =
        typeof error === 'object' && error !== null && 'code' in error
          ? (error as { code: unknown }).code === 'ERR_JWT_EXPIRED'
          : false;
      throw new AppError(
        expired ? 'Sessão expirada.' : 'Token inválido.',
        401,
        expired ? 'TOKEN_EXPIRED' : 'UNAUTHORIZED',
      );
    }

    const userId = payload.sub;
    const tokenVersion = payload.tv;
    if (typeof userId !== 'string' || typeof tokenVersion !== 'number') {
      throw new AppError('Token inválido.', 401, 'UNAUTHORIZED');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, active: true, tokenVersion: true, deletedAt: true },
    });
    if (!user || !user.active || user.deletedAt || user.tokenVersion !== tokenVersion) {
      throw new AppError('Sessão inválida.', 401, 'UNAUTHORIZED');
    }

    req.user = { id: user.id, role: user.role };
    next();
  };
}

/** RBAC: precisa vir depois de `authenticate`. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new AppError('Autenticação necessária.', 401, 'UNAUTHORIZED');
    if (!roles.includes(req.user.role)) {
      throw new AppError('Você não tem permissão para esta ação.', 403, 'FORBIDDEN');
    }
    next();
  };
}
