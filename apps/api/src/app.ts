import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { createErrorMiddleware, createNotFoundHandler } from './middlewares/error.js';
import { requestId } from './middlewares/requestId.js';
import { createHealthRouter, type HealthDeps } from './modules/health/health.routes.js';

export interface AppDeps {
  env: Pick<Env, 'CORS_ORIGINS' | 'TRUST_PROXY' | 'NODE_ENV'>;
  logger: Logger;
  health: HealthDeps;
}

/** Monta o Express pela fábrica (sem singletons) para facilitar testes. */
export function createApp({ env, logger, health }: AppDeps): express.Express {
  const app: Express = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(requestId);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : false,
      credentials: false,
    }),
  );

  // Health fica fora do rate limit para não derrubar probes do orquestrador.
  app.use(createHealthRouter(health));

  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: env.NODE_ENV === 'test' ? 10_000 : 300,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, res) => {
        res.status(429).json({
          error: {
            code: 'RATE_LIMITED',
            message: 'Muitas requisições. Tente novamente em instantes.',
          },
        });
      },
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  // Módulos de domínio entram aqui nas próximas fases.
  app.use('/v1', express.Router());

  app.use(createNotFoundHandler());
  app.use(createErrorMiddleware(logger));

  return app;
}
