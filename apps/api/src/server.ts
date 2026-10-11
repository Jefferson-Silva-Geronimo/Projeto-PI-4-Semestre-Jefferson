import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { createContainer } from './container.js';
import { createPrismaClient } from './database/prisma.js';
import { createEmailSender } from './integrations/email/email.js';
import { createPaymentGateway } from './integrations/payments/gateway.js';
import { createPushSender } from './integrations/push/push.js';
import { startJobs } from './jobs/scheduler.js';

const env = parseEnv();
const logger = createLogger(env);
const prisma = createPrismaClient(env.DATABASE_URL);
const emailSender = createEmailSender(env, logger);
const gateway = createPaymentGateway(env, logger);

const container = createContainer({
  env,
  logger,
  prisma,
  emailSender,
  gateway,
  push: createPushSender(env, logger),
});

const app = createApp({
  env,
  logger,
  prisma,
  emailSender,
  gateway,
  container,
  health: {
    checkReadiness: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
  },
});

const stopJobs = env.JOBS_ENABLED
  ? startJobs({ prisma, logger, container, timezone: env.APP_TIMEZONE })
  : () => undefined;

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'API iniciada');
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'Encerrando servidor');
  stopJobs();
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
