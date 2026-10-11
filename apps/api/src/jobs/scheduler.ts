import type { PrismaClient } from '@prisma/client';
import cron from 'node-cron';
import type { Logger } from 'pino';
import type { Container } from '../container.js';
import { runLocked } from './runLocked.js';

export interface JobDeps {
  prisma: PrismaClient;
  logger: Logger;
  container: Pick<Container, 'scheduling' | 'orders'>;
}

/** Registra os jobs recorrentes (B8) e devolve a função que os interrompe. */
export function startJobs({ prisma, logger, container }: JobDeps): () => void {
  const schedule = (
    expression: string,
    name: string,
    run: (tx: Parameters<Parameters<typeof runLocked>[2]>[0]) => Promise<number>,
    message: string,
  ) =>
    cron.schedule(expression, () => {
      runLocked(prisma, name, async (tx) => {
        const count = await run(tx);
        if (count > 0) logger.info({ count, job: name }, message);
      }).catch((error: unknown) => logger.error({ err: error, job: name }, 'Job falhou'));
    });

  const tasks = [
    schedule(
      '* * * * *',
      'expirePendingOrders',
      (tx) => container.orders.expirePending(tx),
      'Pedidos pendentes expirados',
    ),
    schedule(
      '*/5 * * * *',
      'markNoShows',
      (tx) => container.scheduling.markNoShows(tx),
      'Agendamentos marcados como no-show',
    ),
  ];
  return () => tasks.forEach((task) => task.stop());
}
