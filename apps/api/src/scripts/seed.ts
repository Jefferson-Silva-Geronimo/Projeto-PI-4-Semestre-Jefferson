import { parseEnv } from '../config/env.js';
import { createPrismaClient } from '../database/prisma.js';
import { runSeed } from '../seed/seed.js';

const env = parseEnv();
const prisma = createPrismaClient(env.DATABASE_URL);

try {
  await runSeed(prisma, {
    adminEmail: process.env.SEED_ADMIN_EMAIL,
    adminPassword: process.env.SEED_ADMIN_PASSWORD,
    adminName: process.env.SEED_ADMIN_NAME,
    bcryptCost: env.BCRYPT_COST,
    devData: env.NODE_ENV === 'development' && process.env.SEED_DEV_DATA === 'true',
    log: (message) => process.stdout.write(`${message}\n`),
  });
  process.stdout.write('Seed concluído.\n');
} finally {
  await prisma.$disconnect();
}
