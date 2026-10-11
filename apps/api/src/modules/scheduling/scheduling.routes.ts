import {
  type AvailabilityQuery,
  type ListMyAppointmentsQuery,
  type StaffAgendaQuery,
  availabilityQuerySchema,
  cancelAppointmentSchema,
  createAppointmentSchema,
  idParamsSchema,
  listMyAppointmentsQuerySchema,
  rescheduleAppointmentSchema,
  staffAgendaQuerySchema,
  staffAppointmentStatusSchema,
  staffCreateAppointmentSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { validate, validated } from '../../middlewares/validate.js';
import type { Actor, SchedulingService } from './scheduling.service.js';

interface Deps {
  service: SchedulingService;
  authenticate: RequestHandler;
}

const actorOf = (req: { user?: { id: string; role: Actor['role'] } }): Actor => req.user!;

/** GET /availability — cliente ou equipe de atendimento. */
export function createAvailabilityRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.get(
    '/',
    authenticate,
    requireRole('CLIENTE', 'ATENDENTE', 'ADMIN'),
    validate(availabilityQuerySchema, 'query'),
    async (req, res) => {
      res.json(
        await service.getAvailability(actorOf(req), validated<AvailabilityQuery>(req.query)),
      );
    },
  );
  return router;
}

/** Agendamentos do próprio cliente. */
export function createAppointmentsRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  router.use(authenticate, requireRole('CLIENTE'));

  router.post('/', validate(createAppointmentSchema), async (req, res) => {
    res.status(201).json(await service.create(actorOf(req), req.body));
  });

  router.get('/', validate(listMyAppointmentsQuerySchema, 'query'), async (req, res) => {
    res.json(await service.listMine(req.user!.id, validated<ListMyAppointmentsQuery>(req.query)));
  });

  router.get('/:id', validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.getMine(req.user!.id, req.params.id as string));
  });

  router.patch(
    '/:id/reschedule',
    validate(idParamsSchema, 'params'),
    validate(rescheduleAppointmentSchema),
    async (req, res) => {
      res.json(await service.reschedule(actorOf(req), req.params.id as string, req.body.startsAt));
    },
  );

  router.patch(
    '/:id/cancel',
    validate(idParamsSchema, 'params'),
    validate(cancelAppointmentSchema),
    async (req, res) => {
      res.json(await service.cancelMine(req.user!.id, req.params.id as string, req.body.reason));
    },
  );

  return router;
}

/** Agenda da equipe. Guard por rota: o prefixo /staff é compartilhado. */
export function createStaffAppointmentsRouter({ service, authenticate }: Deps): Router {
  const router = Router();
  const guard = [authenticate, requireRole('ATENDENTE', 'ADMIN')];

  router.get(
    '/appointments',
    ...guard,
    validate(staffAgendaQuerySchema, 'query'),
    async (req, res) => {
      res.json(await service.staffAgenda(validated<StaffAgendaQuery>(req.query)));
    },
  );

  router.get(
    '/appointments/:id',
    ...guard,
    validate(idParamsSchema, 'params'),
    async (req, res) => {
      res.json(await service.staffGet(req.params.id as string));
    },
  );

  router.post(
    '/appointments',
    ...guard,
    validate(staffCreateAppointmentSchema),
    async (req, res) => {
      res.status(201).json(await service.createByStaff(actorOf(req), req.body));
    },
  );

  router.patch(
    '/appointments/:id/status',
    ...guard,
    validate(idParamsSchema, 'params'),
    validate(staffAppointmentStatusSchema),
    async (req, res) => {
      res.json(
        await service.staffSetStatus(actorOf(req), req.params.id as string, req.body, req.ip),
      );
    },
  );

  return router;
}
