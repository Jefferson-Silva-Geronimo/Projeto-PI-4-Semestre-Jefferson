import type { PrismaClient } from '@prisma/client';
import cron from 'node-cron';
import type { Logger } from 'pino';
import type { Container } from '../container.js';
import { dispatchPendingPush } from '../modules/notifications/push-dispatch.js';
import { runLocked } from './runLocked.js';

export interface JobDeps {
  prisma: PrismaClient;
  logger: Logger;
  container: Pick<Container, 'scheduling' | 'orders' | 'reminders' | 'push'>;
  /** Fuso dos jobs diários (ex.: lembretes de manutenção às 09:00). */
  timezone?: string;
}

type Tx = Parameters<Parameters<typeof runLocked>[2]>[0];

/** Registra os jobs recorrentes (B8) e devolve a função que os interrompe. */
export function startJobs({
  prisma,
  logger,
  container,
  timezone = 'America/Sao_Paulo',
}: JobDeps): () => void {
  const schedule = (
    expression: string,
    name: string,
    run: (tx: Tx) => Promise<number>,
    message: string,
    options?: { timezone?: string },
  ) =>
    cron.schedule(
      expression,
      () => {
        runLocked(prisma, name, async (tx) => {
          const count = await run(tx);
          if (count > 0) logger.info({ count, job: name }, message);
        }).catch((error: unknown) => logger.error({ err: error, job: name }, 'Job falhou'));
      },
      options,
    );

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
    schedule(
      '*/15 * * * *',
      'sendAppointmentReminders',
      (tx) => container.reminders.sendAppointmentReminders(tx),
      'Lembretes de agendamento criados',
    ),
    schedule(
      '0 9 * * *',
      'sendMaintenanceReminders',
      (tx) => container.reminders.sendMaintenanceReminders(tx),
      'Lembretes de manutenção criados',
      { timezone },
    ),
    schedule(
      '* * * * *',
      'dispatchPendingPush',
      (tx) => dispatchPendingPush(tx, container.push, logger),
      'Notificações enviadas por push',
    ),
  ];
  return () => tasks.forEach((task) => task.stop());
}
