import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { createLogger } from './config/logger.js';

const env = parseEnv();
const logger = createLogger(env);

const app = createApp({
  env,
  logger,
  // Substituído pela checagem real do banco quando o Prisma entrar (Fase 1).
  health: { checkReadiness: async () => undefined },
});

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'API iniciada');
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'Encerrando servidor');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
