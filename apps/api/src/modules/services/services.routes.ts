import {
  type ListServicesQuery,
  type ServiceDetailQuery,
  createServiceSchema,
  idParamsSchema,
  listServicesQuerySchema,
  serviceDetailQuerySchema,
  setActiveSchema,
  setServicePricesSchema,
  updateServiceSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { validate, validated } from '../../middlewares/validate.js';
import type { ServicesService } from './services.service.js';

interface Deps {
  service: ServicesService;
  authenticate: RequestHandler;
}

/** Catálogo para qualquer usuário autenticado (apenas serviços ativos). */
export function createServicesRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate(listServicesQuerySchema, 'query'), async (req, res) => {
    res.json(await service.listActive(validated<ListServicesQuery>(req.query)));
  });

  router.get(
    '/:id',
    validate(idParamsSchema, 'params'),
    validate(serviceDetailQuerySchema, 'query'),
    async (req, res) => {
      const { vehicleCategory } = validated<ServiceDetailQuery>(req.query);
      res.json(await service.getActive(req.params.id as string, vehicleCategory));
    },
  );

  return router;
}

/** Gestão do catálogo (admin); atendente apenas consulta (RBAC). */
export function createAdminServicesRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate);

  const adminOnly = requireRole('ADMIN');
  const staffRead = requireRole('ADMIN', 'ATENDENTE');

  router.get('/', staffRead, validate(listServicesQuerySchema, 'query'), async (req, res) => {
    res.json(await service.listAll(validated<ListServicesQuery>(req.query)));
  });

  router.get('/:id', staffRead, validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.getAny(req.params.id as string));
  });

  router.post('/', adminOnly, validate(createServiceSchema), async (req, res) => {
    res.status(201).json(await service.create(req.body));
  });

  router.patch(
    '/:id',
    adminOnly,
    validate(idParamsSchema, 'params'),
    validate(updateServiceSchema),
    async (req, res) => {
      res.json(await service.update(req.params.id as string, req.body));
    },
  );

  router.patch(
    '/:id/status',
    adminOnly,
    validate(idParamsSchema, 'params'),
    validate(setActiveSchema),
    async (req, res) => {
      res.json(await service.setActive(req.params.id as string, req.body.active));
    },
  );

  router.put(
    '/:id/prices',
    adminOnly,
    validate(idParamsSchema, 'params'),
    validate(setServicePricesSchema),
    async (req, res) => {
      res.json(await service.setPrices(req.params.id as string, req.body));
    },
  );

  router.delete('/:id', adminOnly, validate(idParamsSchema, 'params'), async (req, res) => {
    await service.remove(req.params.id as string);
    res.status(204).end();
  });

  return router;
}
