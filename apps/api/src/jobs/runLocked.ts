import type { Prisma, PrismaClient } from '@prisma/client';

/**
 * Executa `job` só se este processo obtiver o advisory lock da transação; com várias instâncias
 * da API a tarefa roda uma única vez por disparo (B8).
 */
export async function runLocked(
  prisma: PrismaClient,
  name: string,
  job: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<boolean> {
  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(hashtext(${`job:${name}`})) AS locked`;
      if (!rows[0]?.locked) return false;
      await job(tx);
      return true;
    },
    { timeout: 60_000 },
  );
}
