import { PrismaClient } from '@prisma/client';

const url =
  process.env.TEST_DATABASE_URL ??
  'postgresql://autocenter:autocenter@localhost:5432/autocenter_test';

export const prisma = new PrismaClient({ datasources: { db: { url } } });

/** Esvazia todas as tabelas (exceto migrações) entre testes. */
export async function resetDatabase(): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
