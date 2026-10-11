import {
  type ListStaffQuery,
  createStaffSchema,
  idParamsSchema,
  listStaffQuerySchema,
  updateStaffSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { validate, validated } from '../../middlewares/validate.js';
import type { StaffService } from './staff.service.js';

export function createStaffRouter(deps: {
  service: StaffService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();

  router.use(authenticate, requireRole('ADMIN'));

  router.get('/', validate(listStaffQuerySchema, 'query'), async (req, res) => {
    res.json(await service.list(validated<ListStaffQuery>(req.query)));
  });

  router.post('/', validate(createStaffSchema), async (req, res) => {
    res.status(201).json(await service.create(req.body, req.user!.id));
  });

  router.patch(
    '/:id',
    validate(idParamsSchema, 'params'),
    validate(updateStaffSchema),
    async (req, res) => {
      res.json(await service.update(req.params.id as string, req.body, req.user!.id, req.ip));
    },
  );

  return router;
}
