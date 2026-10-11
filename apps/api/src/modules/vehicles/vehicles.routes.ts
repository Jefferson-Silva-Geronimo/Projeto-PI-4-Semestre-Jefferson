import {
  idParamsSchema,
  staffVehicleQuerySchema,
  updateVehicleSchema,
  vehicleInputSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import type { PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError.js';
import type { VehiclesService } from './vehicles.service.js';

interface Deps {
  service: VehiclesService;
  authenticate: RequestHandler;
  prisma: PrismaClient;
}

/** Rotas do cliente: sempre filtradas pelo usuário autenticado. */
export function createVehiclesRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('CLIENTE'));

  router.get('/', async (req, res) => {
    res.json({ data: await service.list(req.user!.id) });
  });

  router.post('/', validate(vehicleInputSchema), async (req, res) => {
    res.status(201).json(await service.create(req.user!.id, req.body));
  });

  router.get('/:id', validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.get(req.user!.id, req.params.id as string));
  });

  router.patch(
    '/:id',
    validate(idParamsSchema, 'params'),
    validate(updateVehicleSchema),
    async (req, res) => {
      res.json(await service.update(req.user!.id, req.params.id as string, req.body));
    },
  );

  router.delete('/:id', validate(idParamsSchema, 'params'), async (req, res) => {
    await service.remove(req.user!.id, req.params.id as string);
    res.status(204).end();
  });

  router.get('/:id/history', validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.history(req.user!.id, req.params.id as string));
  });

  return router;
}

/** Rotas da equipe (atendente/admin): busca por placa e cadastro no balcão. */
export function createStaffVehiclesRouter({ service, authenticate, prisma }: Deps): Router {
  const router = Router();
  // Guard por rota: outros routers compartilham o prefixo /staff.
  const guard = [authenticate, requireRole('ATENDENTE', 'ADMIN')];

  router.get(
    '/vehicles',
    ...guard,
    validate(staffVehicleQuerySchema, 'query'),
    async (req, res) => {
      const { plate } = req.query as unknown as { plate: string };
      res.json({ data: await service.searchByPlate(plate) });
    },
  );

  router.post(
    '/customers/:id/vehicles',
    ...guard,
    validate(idParamsSchema, 'params'),
    validate(vehicleInputSchema),
    async (req, res) => {
      const customerId = req.params.id as string;
      const customer = await prisma.user.findFirst({
        where: { id: customerId, role: 'CLIENTE', deletedAt: null },
        select: { id: true },
      });
      if (!customer) throw new AppError('Cliente não encontrado.', 404, 'NOT_FOUND');
      res.status(201).json(await service.create(customerId, req.body, req.user!.id));
    },
  );

  return router;
}
