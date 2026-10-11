import type { Prisma, PrismaClient } from '@prisma/client';
import type { Logger } from 'pino';
import type { PushSender } from '../../integrations/push/push.js';

/**
 * Envia por push as notificações ainda não despachadas (`sentAt` nulo) e as marca como enviadas.
 * Falha de rede mantém a notificação pendente para a próxima rodada; tokens inválidos são removidos.
 */
export async function dispatchPendingPush(
  client: PrismaClient | Prisma.TransactionClient,
  sender: PushSender,
  logger: Logger,
  limit = 100,
): Promise<number> {
  const pending = await client.notification.findMany({
    where: { sentAt: null, channel: 'IN_APP' },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });
  if (pending.length === 0) return 0;

  const devices = await client.deviceToken.findMany({
    where: { userId: { in: [...new Set(pending.map((n) => n.userId))] } },
  });
  const tokensByUser = new Map<string, string[]>();
  for (const device of devices) {
    const list = tokensByUser.get(device.userId) ?? [];
    list.push(device.expoPushToken);
    tokensByUser.set(device.userId, list);
  }

  const messages = pending.flatMap((notification) =>
    (tokensByUser.get(notification.userId) ?? []).map((token) => ({
      to: token,
      title: notification.title,
      body: notification.body,
      data: {
        notificationId: notification.id,
        type: notification.type,
        ...(notification.data as object),
      },
    })),
  );

  try {
    const invalid = await sender.send(messages);
    if (invalid.length > 0) {
      await client.deviceToken.deleteMany({ where: { expoPushToken: { in: invalid } } });
    }
  } catch (error) {
    logger.error({ err: error }, 'Falha ao enviar push; tentará novamente');
    return 0;
  }

  await client.notification.updateMany({
    where: { id: { in: pending.map((n) => n.id) } },
    data: { sentAt: new Date() },
  });
  return pending.length;
}
