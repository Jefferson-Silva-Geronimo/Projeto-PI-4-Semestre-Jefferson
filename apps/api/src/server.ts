import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { createPrismaClient } from './database/prisma.js';
import { createSettingsService } from './config/settings.js';
import { startJobs } from './jobs/scheduler.js';
import { createSchedulingService } from './modules/scheduling/scheduling.service.js';
import { createEmailSender } from './integrations/email/email.js';

const env = parseEnv();
const logger = createLogger(env);
const prisma = createPrismaClient(env.DATABASE_URL);

const app = createApp({
  env,
  logger,
  prisma,
  emailSender: createEmailSender(env, logger),
  health: {
    checkReadiness: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
  },
});

const stopJobs = env.JOBS_ENABLED
  ? startJobs({
      prisma,
      logger,
      scheduling: createSchedulingService({ prisma, settings: createSettingsService({ prisma }) }),
    })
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
