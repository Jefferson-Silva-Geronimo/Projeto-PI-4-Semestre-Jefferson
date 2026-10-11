import { localDateSchema } from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middlewares/auth.js';
import { validate, validated } from '../../middlewares/validate.js';
import { toCsv, type Report, type ReportsService } from './reports.service.js';

const reportQuerySchema = z
  .object({
    from: localDateSchema.optional(),
    to: localDateSchema.optional(),
    format: z.enum(['json', 'csv']).default('json'),
  })
  .strict()
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'A data inicial deve ser anterior à final.',
    path: ['from'],
  });

type ReportQuery = z.infer<typeof reportQuerySchema>;

/** Relatórios gerenciais (RF-GES-02/05): JSON ou CSV com `?format=csv`. Somente ADMIN. */
export function createReportsRouter(deps: {
  service: ReportsService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();
  router.use(authenticate, requireRole('ADMIN'));

  const serve =
    (build: (range: { from?: string; to?: string }) => Promise<Report>): RequestHandler =>
    async (req, res) => {
      const { format, ...range } = validated<ReportQuery>(req.query);
      const report = await build(range);
      if (format === 'csv') {
        res
          .type('text/csv; charset=utf-8')
          .setHeader('content-disposition', `attachment; filename="${report.name}.csv"`)
          .send(toCsv(report));
        return;
      }
      res.json(report);
    };

  const query = validate(reportQuerySchema, 'query');
  router.get(
    '/revenue',
    query,
    serve((r) => service.revenue(r)),
  );
  router.get(
    '/no-show',
    query,
    serve((r) => service.noShow(r)),
  );
  router.get(
    '/technicians',
    query,
    serve((r) => service.technicians(r)),
  );
  router.get(
    '/products',
    query,
    serve((r) => service.products(r)),
  );

  return router;
}
