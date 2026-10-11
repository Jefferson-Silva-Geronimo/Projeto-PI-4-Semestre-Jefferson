import { Router } from 'express';

export interface HealthDeps {
  /** Verifica dependências (ex.: banco). Deve rejeitar quando indisponível. */
  checkReadiness: () => Promise<void>;
}

export function createHealthRouter({ checkReadiness }: HealthDeps): Router {
  const router = Router();

  // A raiz da API orienta quem abre o endereço no navegador por engano.
  router.get('/', (_req, res) => {
    res.json({
      name: 'AutoCenter API',
      status: 'ok',
      message:
        'Esta é a API. O aplicativo web fica em outra porta (padrão: http://localhost:8081).',
    });
  });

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
