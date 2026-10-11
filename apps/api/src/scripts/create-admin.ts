import { createStaffSchema } from '@autocenter/contracts';
import { parseEnv } from '../config/env.js';
import { createPrismaClient } from '../database/prisma.js';
import { createStaffService } from '../modules/staff/staff.service.js';

/**
 * Cria um administrador (F6).
 * Uso: npm run create-admin -w @autocenter/api -- --name "Fulano" --email fulano@x.com
 * A senha vem de CREATE_ADMIN_PASSWORD (não aceitamos senha em argumento, que vaza no histórico).
 */
function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const env = parseEnv();
const prisma = createPrismaClient(env.DATABASE_URL);

try {
  const input = createStaffSchema.parse({
    name: arg('name'),
    email: arg('email'),
    password: process.env.CREATE_ADMIN_PASSWORD,
    role: 'ADMIN',
  });
  const service = createStaffService({ prisma, bcryptCost: env.BCRYPT_COST });
  const admin = await service.create(input, null);
  process.stdout.write(`Administrador criado: ${admin.email} (${admin.id})\n`);
} catch (error) {
  process.stderr.write(`Falha ao criar administrador: ${(error as Error).message}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
