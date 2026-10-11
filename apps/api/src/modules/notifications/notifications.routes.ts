import { idParamsSchema, paginationQuerySchema } from '@autocenter/contracts';
import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { validate, validated } from '../../middlewares/validate.js';
import { AppError } from '../../shared/errors/AppError.js';
import { pageArgs, toPaginated } from '../../shared/pagination.js';

type PageQuery = { page: number; pageSize: number };

/** Caixa de entrada do usuário autenticado (qualquer papel). */
export function createNotificationsRouter(deps: {
  prisma: PrismaClient;
  authenticate: RequestHandler;
}): Router {
  const { prisma, authenticate } = deps;
  const router = Router();
  router.use(authenticate);

  router.get('/', validate(paginationQuerySchema, 'query'), async (req, res) => {
    const query = validated<PageQuery>(req.query);
    const where = { userId: req.user!.id };
    const [rows, total, unread] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);
    res.json({ ...toPaginated(rows, total, query), unread });
  });

  router.patch('/:id/read', validate(idParamsSchema, 'params'), async (req, res) => {
    const result = await prisma.notification.updateMany({
      where: { id: req.params.id as string, userId: req.user!.id, readAt: null },
      data: { readAt: new Date() },
    });
    if (result.count === 0) {
      const exists = await prisma.notification.count({
        where: { id: req.params.id as string, userId: req.user!.id },
      });
      if (exists === 0) throw new AppError('Notificação não encontrada.', 404, 'NOT_FOUND');
    }
    res.status(204).end();
  });

  return router;
}
