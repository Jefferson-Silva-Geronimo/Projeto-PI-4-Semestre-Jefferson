import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { createContainer, type Container } from './container.js';
import type { EmailSender } from './integrations/email/email.js';
import type { PaymentGateway } from './integrations/payments/gateway.js';
import { createAuthenticate, requireRole } from './middlewares/auth.js';
import { createErrorMiddleware, createNotFoundHandler } from './middlewares/error.js';
import { requestId } from './middlewares/requestId.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import {
  createAuditLogsRouter,
  createDevicesRouter,
  createRemindersRouter,
  createStaffCustomersRouter,
} from './modules/customers/customers.routes.js';
import { createHealthRouter, type HealthDeps } from './modules/health/health.routes.js';
import { createNotificationsRouter } from './modules/notifications/notifications.routes.js';
import {
  createBaysRouter,
  createBusinessHoursRouter,
  createScheduleExceptionsRouter,
  createSettingsRouter,
} from './modules/schedule-config/schedule-config.routes.js';
import {
  createAppointmentsRouter,
  createAvailabilityRouter,
  createStaffAppointmentsRouter,
} from './modules/scheduling/scheduling.routes.js';
import {
  createAdminServicesRouter,
  createServicesRouter,
} from './modules/services/services.routes.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';
import { createStaffRouter } from './modules/staff/staff.routes.js';
import {
  createAdminProductsRouter,
  createCartRouter,
  createOrdersRouter,
  createPaymentsRouter,
  createProductsRouter,
  createStaffOrdersRouter,
} from './modules/store/store.routes.js';
import {
  createStaffVehiclesRouter,
  createVehiclesRouter,
} from './modules/vehicles/vehicles.routes.js';
import {
  createStaffWorkOrdersRouter,
  createWorkOrdersRouter,
} from './modules/work-orders/work-orders.routes.js';

export interface AppDeps {
  env: Env;
  logger: Logger;
  prisma: PrismaClient;
  emailSender: EmailSender;
  gateway: PaymentGateway;
  health: HealthDeps;
  /** Relógio injetável (testes); padrão: Date atual. */
  now?: () => Date;
  /** Container já montado (usado pelo servidor para compartilhar serviços com os jobs). */
  container?: Container;
}

function limiter(options: { windowMs: number; limit: number; env: Env }) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.env.NODE_ENV === 'test' ? 10_000 : options.limit,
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
export function createApp(deps: AppDeps): Express {
  const { env, logger, prisma, health } = deps;
  const c = deps.container ?? createContainer(deps);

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

  // Identidade
  v1.use(
    '/auth',
    createAuthRouter({
      service: c.auth,
      authenticate,
      credentialsLimiter: limiter({ windowMs: 15 * 60_000, limit: 20, env }),
      recoveryLimiter: limiter({ windowMs: 30 * 60_000, limit: 10, env }),
    }),
  );
  v1.use('/notifications', createNotificationsRouter({ prisma, authenticate }));
  v1.use('/devices', createDevicesRouter({ service: c.customers, authenticate }));
  v1.use('/reminders', createRemindersRouter({ service: c.customers, authenticate }));

  // Cadastros do cliente e catálogo
  v1.use('/vehicles', createVehiclesRouter({ service: c.vehicles, authenticate, prisma }));
  v1.use('/services', createServicesRouter({ service: c.services, authenticate }));

  // Agenda e ordens de serviço
  v1.use('/availability', createAvailabilityRouter({ service: c.scheduling, authenticate }));
  v1.use('/appointments', createAppointmentsRouter({ service: c.scheduling, authenticate }));
  v1.use('/work-orders', createWorkOrdersRouter({ service: c.workOrders, authenticate }));

  // Loja
  v1.use('/products', createProductsRouter({ service: c.products, authenticate }));
  v1.use('/cart', createCartRouter({ service: c.cart, authenticate }));
  v1.use('/orders', createOrdersRouter({ service: c.orders, authenticate }));
  v1.use('/payments', createPaymentsRouter({ orders: c.orders, gateway: c.gateway, authenticate }));

  // Equipe: routers compartilham /staff, então cada rota tem o seu guard.
  v1.use('/staff', createStaffCustomersRouter({ service: c.customers, authenticate }));
  v1.use('/staff', createStaffVehiclesRouter({ service: c.vehicles, authenticate, prisma }));
  v1.use('/staff', createStaffAppointmentsRouter({ service: c.scheduling, authenticate }));
  v1.use('/staff', createStaffWorkOrdersRouter({ service: c.workOrders, authenticate }));
  v1.use('/staff', createStaffOrdersRouter({ service: c.orders, authenticate }));
  const dashboard = express.Router();
  dashboard.get(
    '/dashboard',
    authenticate,
    requireRole('TECNICO', 'ATENDENTE', 'ADMIN'),
    async (req, res) => {
      res.json(await c.dashboard.get(req.user!));
    },
  );
  v1.use('/staff', dashboard);

  // Administração (prefixos próprios; o guard ADMIN fica em cada router)
  v1.use('/admin/staff', createStaffRouter({ service: c.staff, authenticate }));
  v1.use('/admin/services', createAdminServicesRouter({ service: c.services, authenticate }));
  v1.use('/admin/reports', createReportsRouter({ service: c.reports, authenticate }));
  v1.use('/admin/audit-logs', createAuditLogsRouter({ service: c.customers, authenticate }));
  v1.use('/admin/products', createAdminProductsRouter({ service: c.products, authenticate }));
  const configDeps = { service: c.scheduleConfig, settings: c.settings, authenticate };
  v1.use('/admin/bays', createBaysRouter(configDeps));
  v1.use('/admin/business-hours', createBusinessHoursRouter(configDeps));
  v1.use('/admin/schedule-exceptions', createScheduleExceptionsRouter(configDeps));
  v1.use('/admin/settings', createSettingsRouter(configDeps));

  app.use('/v1', v1);

  app.use(createNotFoundHandler());
  app.use(createErrorMiddleware(logger));

  return app;
}
