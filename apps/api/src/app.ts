import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import type { EmailSender } from './integrations/email/email.js';
import { createAuthenticate } from './middlewares/auth.js';
import { createErrorMiddleware, createNotFoundHandler } from './middlewares/error.js';
import { requestId } from './middlewares/requestId.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createStaffRouter } from './modules/staff/staff.routes.js';
import { createStaffService } from './modules/staff/staff.service.js';
import {
  createStaffVehiclesRouter,
  createVehiclesRouter,
} from './modules/vehicles/vehicles.routes.js';
import { createVehiclesService } from './modules/vehicles/vehicles.service.js';
import {
  createAdminServicesRouter,
  createServicesRouter,
} from './modules/services/services.routes.js';
import { createServicesService } from './modules/services/services.service.js';
import { createSettingsService } from './config/settings.js';
import {
  createAppointmentsRouter,
  createAvailabilityRouter,
  createStaffAppointmentsRouter,
} from './modules/scheduling/scheduling.routes.js';
import { createSchedulingService } from './modules/scheduling/scheduling.service.js';
import {
  createBaysRouter,
  createBusinessHoursRouter,
  createScheduleExceptionsRouter,
  createSettingsRouter,
} from './modules/schedule-config/schedule-config.routes.js';
import { createScheduleConfigService } from './modules/schedule-config/schedule-config.service.js';
import { createNotificationsRouter } from './modules/notifications/notifications.routes.js';
import {
  createStaffWorkOrdersRouter,
  createWorkOrdersRouter,
} from './modules/work-orders/work-orders.routes.js';
import { createWorkOrdersService } from './modules/work-orders/work-orders.service.js';
import { createHealthRouter, type HealthDeps } from './modules/health/health.routes.js';

export interface AppDeps {
  env: Env;
  logger: Logger;
  prisma: PrismaClient;
  emailSender: EmailSender;
  health: HealthDeps;
  /** Relógio injetável (testes); padrão: Date atual. */
  now?: () => Date;
}

function limiter(options: { windowMs: number; limit: number; testLimit?: number; env: Env }) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.env.NODE_ENV === 'test' ? (options.testLimit ?? 10_000) : options.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Muitas requisições. Tente novamente em instantes.',
        },
      });
    },
  });
}

/** Monta o Express pela fábrica (sem singletons) para facilitar testes. */
export function createApp({ env, logger, prisma, emailSender, health, now }: AppDeps): Express {
  const app: Express = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(requestId);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : false,
      credentials: false,
    }),
  );

  // Health fica fora do rate limit para não derrubar probes do orquestrador.
  app.use(createHealthRouter(health));

  app.use(limiter({ windowMs: 60_000, limit: 300, env }));
  app.use(express.json({ limit: '1mb' }));

  const authenticate = createAuthenticate({ prisma, jwtSecret: env.JWT_SECRET });
  const v1 = express.Router();

  v1.use(
    '/auth',
    createAuthRouter({
      service: createAuthService({ prisma, env, emailSender, logger }),
      authenticate,
      credentialsLimiter: limiter({ windowMs: 15 * 60_000, limit: 20, env }),
      recoveryLimiter: limiter({ windowMs: 30 * 60_000, limit: 10, env }),
    }),
  );

  v1.use(
    '/admin/staff',
    createStaffRouter({
      service: createStaffService({ prisma, bcryptCost: env.BCRYPT_COST }),
      authenticate,
    }),
  );

  const vehicles = createVehiclesService({ prisma });
  v1.use('/vehicles', createVehiclesRouter({ service: vehicles, authenticate, prisma }));
  v1.use('/staff', createStaffVehiclesRouter({ service: vehicles, authenticate, prisma }));

  const services = createServicesService({ prisma });
  v1.use('/services', createServicesRouter({ service: services, authenticate }));
  v1.use('/admin/services', createAdminServicesRouter({ service: services, authenticate }));

  const settings = createSettingsService({ prisma });
  const scheduling = createSchedulingService({ prisma, settings, now });
  v1.use('/availability', createAvailabilityRouter({ service: scheduling, authenticate }));
  v1.use('/appointments', createAppointmentsRouter({ service: scheduling, authenticate }));
  v1.use('/staff', createStaffAppointmentsRouter({ service: scheduling, authenticate }));

  const workOrders = createWorkOrdersService({ prisma, settings, scheduling, now });
  v1.use('/work-orders', createWorkOrdersRouter({ service: workOrders, authenticate }));
  v1.use('/staff', createStaffWorkOrdersRouter({ service: workOrders, authenticate }));
  v1.use('/notifications', createNotificationsRouter({ prisma, authenticate }));

  const scheduleConfig = createScheduleConfigService({ prisma });
  const configDeps = { service: scheduleConfig, settings, authenticate };
  v1.use('/admin/bays', createBaysRouter(configDeps));
  v1.use('/admin/business-hours', createBusinessHoursRouter(configDeps));
  v1.use('/admin/schedule-exceptions', createScheduleExceptionsRouter(configDeps));
  v1.use('/admin/settings', createSettingsRouter(configDeps));

  app.use('/v1', v1);

  app.use(createNotFoundHandler());
  app.use(createErrorMiddleware(logger));

  return app;
}
