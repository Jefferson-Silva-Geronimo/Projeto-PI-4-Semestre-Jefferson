import {
  createBaySchema,
  idParamsSchema,
  listScheduleExceptionsQuerySchema,
  scheduleExceptionSchema,
  setBusinessHoursSchema,
  updateBaySchema,
  updateSettingsSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import type { SettingsService } from '../../config/settings.js';
import { requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import type { ScheduleConfigService } from './schedule-config.service.js';

interface Deps {
  service: ScheduleConfigService;
  settings: SettingsService;
  authenticate: RequestHandler;
}

/** Configuração da agenda e políticas: somente ADMIN. Cada router tem prefixo próprio. */
export function createBaysRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('ADMIN'));

  router.get('/', async (_req, res) => {
    res.json({ data: await service.listBays() });
  });
  router.post('/', validate(createBaySchema), async (req, res) => {
    res.status(201).json(await service.createBay(req.body));
  });
  router.patch(
    '/:id',
    validate(idParamsSchema, 'params'),
    validate(updateBaySchema),
    async (req, res) => {
      res.json(await service.updateBay(req.params.id as string, req.body));
    },
  );
  router.delete('/:id', validate(idParamsSchema, 'params'), async (req, res) => {
    await service.deleteBay(req.params.id as string);
    res.status(204).end();
  });
  return router;
}

export function createBusinessHoursRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('ADMIN'));

  router.get('/', async (_req, res) => {
    res.json({ data: await service.listBusinessHours() });
  });
  router.put('/', validate(setBusinessHoursSchema), async (req, res) => {
    res.json({ data: await service.setBusinessHours(req.body, req.user!.id, req.ip) });
  });
  return router;
}

export function createScheduleExceptionsRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('ADMIN'));

  router.get('/', validate(listScheduleExceptionsQuerySchema, 'query'), async (req, res) => {
    res.json({ data: await service.listExceptions(req.query as { from?: string; to?: string }) });
  });
  router.post('/', validate(scheduleExceptionSchema), async (req, res) => {
    res.status(201).json(await service.createException(req.body));
  });
  router.delete('/:id', validate(idParamsSchema, 'params'), async (req, res) => {
    await service.deleteException(req.params.id as string);
    res.status(204).end();
  });
  return router;
}

export function createSettingsRouter({ settings, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('ADMIN'));

  router.get('/', async (_req, res) => {
    res.json(await settings.get());
  });
  router.put('/', validate(updateSettingsSchema), async (req, res) => {
    res.json(await settings.update(req.body, req.user!.id, req.ip));
  });
  return router;
}
