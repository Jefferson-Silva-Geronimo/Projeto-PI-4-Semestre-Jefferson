import type { Prisma, PrismaClient } from '@prisma/client';

export interface NotificationInput {
  userId: string;
  type: string;
  title: string;
  /** Texto completo e legível por leitor de tela; nunca só ícone/emoji (A11Y-21). */
  body: string;
  data?: Prisma.InputJsonValue;
}

/** Caixa de entrada in-app. Push/e-mail entram como adapters na fase 5. */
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
      sentAt: new Date(),
    },
  });
}
