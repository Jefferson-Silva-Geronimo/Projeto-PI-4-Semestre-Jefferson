import type { PrismaClient } from '@prisma/client';
import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { createSettingsService } from './config/settings.js';
import type { EmailSender } from './integrations/email/email.js';
import type { PaymentGateway } from './integrations/payments/gateway.js';
import { NoopPushSender, type PushSender } from './integrations/push/push.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createCustomersService } from './modules/customers/customers.service.js';
import { createDashboardService } from './modules/dashboard/dashboard.service.js';
import { createScheduleConfigService } from './modules/schedule-config/schedule-config.service.js';
import { createSchedulingService } from './modules/scheduling/scheduling.service.js';
import { createServicesService } from './modules/services/services.service.js';
import { createStaffService } from './modules/staff/staff.service.js';
import { createReportsService } from './modules/reports/reports.service.js';
import { createRemindersService } from './modules/reminders/reminders.service.js';
import { createCartService } from './modules/store/cart.service.js';
import { createOrdersService } from './modules/store/orders.service.js';
import { createProductsService } from './modules/store/products.service.js';
import { createVehiclesService } from './modules/vehicles/vehicles.service.js';
import { createWorkOrdersService } from './modules/work-orders/work-orders.service.js';

export interface ContainerDeps {
  env: Env;
  logger: Logger;
  prisma: PrismaClient;
  emailSender: EmailSender;
  gateway: PaymentGateway;
  push?: PushSender;
  now?: () => Date;
}

/**
 * Composição das dependências (sem singletons): HTTP e jobs usam as mesmas instâncias, e os
 * testes podem injetar relógio, e-mail e gateway falsos.
 */
export function createContainer({
  env,
  logger,
  prisma,
  emailSender,
  gateway,
  push = new NoopPushSender(),
  now,
}: ContainerDeps) {
  const settings = createSettingsService({ prisma });
  const scheduling = createSchedulingService({ prisma, settings, now });
  const orders = createOrdersService({ prisma, settings, gateway, logger, now });

  return {
    settings,
    scheduling,
    orders,
    gateway,
    auth: createAuthService({ prisma, env, emailSender, logger }),
    staff: createStaffService({ prisma, bcryptCost: env.BCRYPT_COST }),
    vehicles: createVehiclesService({ prisma }),
    services: createServicesService({ prisma }),
    scheduleConfig: createScheduleConfigService({ prisma }),
    workOrders: createWorkOrdersService({ prisma, settings, scheduling, now }),
    products: createProductsService({ prisma }),
    cart: createCartService({ prisma }),
    customers: createCustomersService({ prisma }),
    reminders: createRemindersService({ prisma, settings, now }),
    reports: createReportsService({ prisma, settings, now }),
    push,
    dashboard: createDashboardService({ prisma, settings, now }),
  };
}

export type Container = ReturnType<typeof createContainer>;
