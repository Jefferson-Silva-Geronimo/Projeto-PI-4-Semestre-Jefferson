import { Router } from 'express';

export interface HealthDeps {
  /** Verifica dependências (ex.: banco). Deve rejeitar quando indisponível. */
  checkReadiness: () => Promise<void>;
}

export function createHealthRouter({ checkReadiness }: HealthDeps): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/ready', async (_req, res) => {
    try {
      await checkReadiness();
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  return router;
}
