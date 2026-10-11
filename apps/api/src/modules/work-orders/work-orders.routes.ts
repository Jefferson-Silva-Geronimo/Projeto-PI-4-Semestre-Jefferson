import {
  type ListWorkOrdersQuery,
  addItemSchema,
  addPhotoSchema,
  approvalDecisionSchema,
  checkInSchema,
  idParamsSchema,
  itemParamsSchema,
  listWorkOrdersQuerySchema,
  manualApprovalSchema,
  manualPaymentSchema,
  patchWorkOrderSchema,
  paymentParamsSchema,
  photoParamsSchema,
  refundSchema,
  walkInSchema,
  workOrderActionSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { validate, validated } from '../../middlewares/validate.js';
import type { Actor } from '../scheduling/scheduling.service.js';
import type { WorkOrdersService } from './work-orders.service.js';

interface Deps {
  service: WorkOrdersService;
  authenticate: RequestHandler;
}

const actorOf = (req: { user?: { id: string; role: Actor['role'] } }): Actor => req.user!;

/** OS do próprio cliente + decisão sobre itens extras. */
export function createWorkOrdersRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('CLIENTE'));

  router.get('/', validate(listWorkOrdersQuerySchema, 'query'), async (req, res) => {
    res.json(await service.listMine(req.user!.id, validated<ListWorkOrdersQuery>(req.query)));
  });

  router.get('/:id', validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.getMine(req.user!.id, req.params.id as string));
  });

  router.post(
    '/:id/items/:itemId/approval',
    validate(itemParamsSchema, 'params'),
    validate(approvalDecisionSchema),
    async (req, res) => {
      res.json(
        await service.approveByCustomer(
          req.user!.id,
          req.params.id as string,
          req.params.itemId as string,
          req.body,
        ),
      );
    },
  );

  return router;
}

/**
 * Operação da equipe. O prefixo /staff é compartilhado com outros routers, então o guard é
 * aplicado por rota (nunca com router.use).
 */
export function createStaffWorkOrdersRouter({ service, authenticate }: Deps): Router {
  const router = Router();

  const anyStaff = [authenticate, requireRole('TECNICO', 'ATENDENTE', 'ADMIN')];
  const front = [authenticate, requireRole('ATENDENTE', 'ADMIN')];
  const adminOnly = [authenticate, requireRole('ADMIN')];

  router.post(
    '/appointments/:id/check-in',
    ...front,
    validate(idParamsSchema, 'params'),
    validate(checkInSchema),
    async (req, res) => {
      res
        .status(201)
        .json(await service.checkInAppointment(actorOf(req), req.params.id as string, req.body));
    },
  );

  router.post('/walk-ins', ...front, validate(walkInSchema), async (req, res) => {
    res.status(201).json(await service.walkIn(actorOf(req), req.body));
  });

  router.get('/queue', ...front, async (req, res) => {
    res.json(await service.queue(actorOf(req)));
  });

  router.get(
    '/work-orders',
    ...anyStaff,
    validate(listWorkOrdersQuerySchema, 'query'),
    async (req, res) => {
      res.json(await service.listStaff(actorOf(req), validated<ListWorkOrdersQuery>(req.query)));
    },
  );

  router.get(
    '/work-orders/:id',
    ...anyStaff,
    validate(idParamsSchema, 'params'),
    async (req, res) => {
      res.json(await service.getStaff(actorOf(req), req.params.id as string));
    },
  );

  router.patch(
    '/work-orders/:id',
    ...anyStaff,
    validate(idParamsSchema, 'params'),
    validate(patchWorkOrderSchema),
    async (req, res) => {
      res.json(await service.patch(actorOf(req), req.params.id as string, req.body));
    },
  );

  router.post(
    '/work-orders/:id/items',
    ...anyStaff,
    validate(idParamsSchema, 'params'),
    validate(addItemSchema),
    async (req, res) => {
      res
        .status(201)
        .json(await service.addItem(actorOf(req), req.params.id as string, req.body, req.ip));
    },
  );

  router.delete(
    '/work-orders/:id/items/:itemId',
    ...anyStaff,
    validate(itemParamsSchema, 'params'),
    async (req, res) => {
      res.json(
        await service.removeItem(
          actorOf(req),
          req.params.id as string,
          req.params.itemId as string,
          req.ip,
        ),
      );
    },
  );

  router.post(
    '/work-orders/:id/items/:itemId/request-approval',
    ...anyStaff,
    validate(itemParamsSchema, 'params'),
    async (req, res) => {
      res.json(
        await service.resendApproval(
          actorOf(req),
          req.params.id as string,
          req.params.itemId as string,
        ),
      );
    },
  );

  router.post(
    '/work-orders/:id/items/:itemId/approve-manually',
    ...front,
    validate(itemParamsSchema, 'params'),
    validate(manualApprovalSchema),
    async (req, res) => {
      res.json(
        await service.approveManually(
          actorOf(req),
          req.params.id as string,
          req.params.itemId as string,
          req.body,
          req.ip,
        ),
      );
    },
  );

  router.post(
    '/work-orders/:id/photos',
    ...anyStaff,
    validate(idParamsSchema, 'params'),
    validate(addPhotoSchema),
    async (req, res) => {
      res.status(201).json(await service.addPhoto(actorOf(req), req.params.id as string, req.body));
    },
  );

  router.delete(
    '/work-orders/:id/photos/:photoId',
    ...anyStaff,
    validate(photoParamsSchema, 'params'),
    async (req, res) => {
      res.json(
        await service.removePhoto(
          actorOf(req),
          req.params.id as string,
          req.params.photoId as string,
        ),
      );
    },
  );

  router.patch(
    '/work-orders/:id/status',
    ...anyStaff,
    validate(idParamsSchema, 'params'),
    validate(workOrderActionSchema),
    async (req, res) => {
      res.json(await service.applyAction(actorOf(req), req.params.id as string, req.body, req.ip));
    },
  );

  router.post(
    '/work-orders/:id/payments',
    ...front,
    validate(idParamsSchema, 'params'),
    validate(manualPaymentSchema),
    async (req, res) => {
      res
        .status(201)
        .json(await service.addPayment(actorOf(req), req.params.id as string, req.body));
    },
  );

  router.post(
    '/work-orders/:id/payments/:paymentId/refund',
    ...adminOnly,
    validate(paymentParamsSchema, 'params'),
    validate(refundSchema),
    async (req, res) => {
      res.json(
        await service.refundPayment(
          actorOf(req),
          req.params.id as string,
          req.params.paymentId as string,
          req.body.reason,
          req.ip,
        ),
      );
    },
  );

  return router;
}
