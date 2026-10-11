import type { PrismaClient } from '@prisma/client';
import cron from 'node-cron';
import type { Logger } from 'pino';
import type { SchedulingService } from '../modules/scheduling/scheduling.service.js';
import { runLocked } from './runLocked.js';

export interface JobDeps {
  prisma: PrismaClient;
  logger: Logger;
  scheduling: SchedulingService;
}

/** Registra os jobs recorrentes e devolve a função que os interrompe. */
export function startJobs({ prisma, logger, scheduling }: JobDeps): () => void {
  const tasks = [
    cron.schedule('*/5 * * * *', () => {
      runLocked(prisma, 'markNoShows', async (tx) => {
        const count = await scheduling.markNoShows(tx);
        if (count > 0) logger.info({ count }, 'Agendamentos marcados como no-show');
      }).catch((error: unknown) => logger.error({ err: error }, 'Job markNoShows falhou'));
    }),
  ];
  return () => tasks.forEach((task) => task.stop());
}
