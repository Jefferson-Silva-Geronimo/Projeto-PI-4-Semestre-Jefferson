import {
  type AuditLogsQuery,
  type SearchCustomersQuery,
  auditLogsQuerySchema,
  createGuestCustomerSchema,
  deviceParamsSchema,
  idParamsSchema,
  registerDeviceSchema,
  searchCustomersQuerySchema,
  updateReminderSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { validate, validated } from '../../middlewares/validate.js';
import type { CustomersService } from './customers.service.js';

interface Deps {
  service: CustomersService;
  authenticate: RequestHandler;
}

/** Clientes na visão da equipe. Guard por rota (prefixo /staff compartilhado). */
export function createStaffCustomersRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  const guard = [authenticate, requireRole('ATENDENTE', 'ADMIN')];

  router.get('/technicians', ...guard, async (_req, res) => {
    res.json({ data: await service.technicians() });
  });

  router.get(
    '/customers',
    ...guard,
    validate(searchCustomersQuerySchema, 'query'),
    async (req, res) => {
      res.json(await service.search(validated<SearchCustomersQuery>(req.query)));
    },
  );

  router.post('/customers', ...guard, validate(createGuestCustomerSchema), async (req, res) => {
    res.status(201).json(await service.createGuest(req.body, req.user!.id));
  });

  router.get('/customers/:id', ...guard, validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.get(req.params.id as string));
  });

  return router;
}

/** Lembretes de manutenção do próprio cliente. */
export function createRemindersRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('CLIENTE'));

  router.get('/', async (req, res) => {
    res.json({ data: await service.listReminders(req.user!.id) });
  });

  router.patch(
    '/:id',
    validate(idParamsSchema, 'params'),
    validate(updateReminderSchema),
    async (req, res) => {
      await service.updateReminder(req.user!.id, req.params.id as string, req.body);
      res.status(204).end();
    },
  );

  return router;
}

/** Tokens de push do aparelho (qualquer usuário autenticado). */
export function createDevicesRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate);

  router.post('/', validate(registerDeviceSchema), async (req, res) => {
    await service.registerDevice(req.user!.id, req.body);
    res.status(204).end();
  });

  router.delete('/:token', validate(deviceParamsSchema, 'params'), async (req, res) => {
    await service.removeDevice(req.user!.id, req.params.token as string);
    res.status(204).end();
  });

  return router;
}

export function createAuditLogsRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('ADMIN'));

  router.get('/', validate(auditLogsQuerySchema, 'query'), async (req, res) => {
    res.json(await service.auditLogs(validated<AuditLogsQuery>(req.query)));
  });

  return router;
}
