import type { Prisma, PrismaClient } from '@prisma/client';

export interface NotificationInput {
  userId: string;
  type: string;
  title: string;
  /** Texto completo e legível por leitor de tela; nunca só ícone/emoji (A11Y-21). */
  body: string;
  data?: Prisma.InputJsonValue;
}

/** Caixa de entrada in-app; o push é despachado depois por job, fora da transação. */
export async function notify(
  client: PrismaClient | Prisma.TransactionClient,
  input: NotificationInput,
): Promise<void> {
  await client.notification.create({
    data: {
      userId: input.userId,
      channel: 'IN_APP',
      type: input.type,
      title: input.title,
      body: input.body,
      data: input.data,
      // `sentAt` nulo = push ainda não despachado (job dispatchPendingPush).
    },
  });
}
