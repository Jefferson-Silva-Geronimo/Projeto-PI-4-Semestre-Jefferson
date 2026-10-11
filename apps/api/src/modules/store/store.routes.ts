import {
  type AdminListProductsQuery,
  type ListOrdersQuery,
  type ListProductsQuery,
  addCartItemSchema,
  adminListProductsQuerySchema,
  cartItemParamsSchema,
  createProductSchema,
  idParamsSchema,
  listOrdersQuerySchema,
  listProductsQuerySchema,
  paginationQuerySchema,
  setActiveSchema,
  staffOrderStatusSchema,
  stockMovementSchema,
  updateCartItemSchema,
  updateProductSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { validate, validated } from '../../middlewares/validate.js';
import type { PaymentGateway } from '../../integrations/payments/gateway.js';
import { AppError } from '../../shared/errors/AppError.js';
import type { CartService } from './cart.service.js';
import type { OrdersService } from './orders.service.js';
import type { ProductsService } from './products.service.js';

type PageQuery = { page: number; pageSize: number };

/** Catálogo para qualquer usuário autenticado; "serve no meu carro" só para cliente. */
export function createProductsRouter(deps: {
  service: ProductsService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();
  router.use(authenticate);

  router.get('/', validate(listProductsQuerySchema, 'query'), async (req, res) => {
    res.json(await service.listActive(req.user!.id, validated<ListProductsQuery>(req.query)));
  });

  router.get('/:id', validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.getActive(req.params.id as string));
  });

  return router;
}

/** Gestão de produtos e estoque: admin; atendente apenas consulta. */
export function createAdminProductsRouter(deps: {
  service: ProductsService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();
  router.use(authenticate);

  const adminOnly = requireRole('ADMIN');
  const staffRead = requireRole('ADMIN', 'ATENDENTE');

  router.get('/', staffRead, validate(adminListProductsQuerySchema, 'query'), async (req, res) => {
    res.json(await service.listAdmin(validated<AdminListProductsQuery>(req.query)));
  });

  router.get('/:id', staffRead, validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.getAdmin(req.params.id as string));
  });

  router.get(
    '/:id/movements',
    staffRead,
    validate(idParamsSchema, 'params'),
    validate(paginationQuerySchema, 'query'),
    async (req, res) => {
      res.json(await service.movements(req.params.id as string, validated<PageQuery>(req.query)));
    },
  );

  router.post('/', adminOnly, validate(createProductSchema), async (req, res) => {
    res.status(201).json(await service.create(req.body, req.user!.id));
  });

  router.patch(
    '/:id',
    adminOnly,
    validate(idParamsSchema, 'params'),
    validate(updateProductSchema),
    async (req, res) => {
      res.json(await service.update(req.params.id as string, req.body));
    },
  );

  router.patch(
    '/:id/status',
    adminOnly,
    validate(idParamsSchema, 'params'),
    validate(setActiveSchema),
    async (req, res) => {
      res.json(await service.setActive(req.params.id as string, req.body.active));
    },
  );

  router.post(
    '/:id/stock',
    adminOnly,
    validate(idParamsSchema, 'params'),
    validate(stockMovementSchema),
    async (req, res) => {
      res
        .status(201)
        .json(await service.moveStock(req.params.id as string, req.body, req.user!.id, req.ip));
    },
  );

  router.delete('/:id', adminOnly, validate(idParamsSchema, 'params'), async (req, res) => {
    await service.remove(req.params.id as string);
    res.status(204).end();
  });

  return router;
}

export function createCartRouter(deps: {
  service: CartService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();
  router.use(authenticate, requireRole('CLIENTE'));

  router.get('/', async (req, res) => {
    res.json(await service.view(req.user!.id));
  });

  router.post('/items', validate(addCartItemSchema), async (req, res) => {
    res.status(201).json(await service.addItem(req.user!.id, req.body));
  });

  router.patch(
    '/items/:itemId',
    validate(cartItemParamsSchema, 'params'),
    validate(updateCartItemSchema),
    async (req, res) => {
      res.json(await service.updateItem(req.user!.id, req.params.itemId as string, req.body));
    },
  );

  router.delete('/items/:itemId', validate(cartItemParamsSchema, 'params'), async (req, res) => {
    res.json(await service.removeItem(req.user!.id, req.params.itemId as string));
  });

  router.delete('/', async (req, res) => {
    res.json(await service.clear(req.user!.id));
  });

  return router;
}

/** /payments: checkout e retomada (cliente) e webhook (público, assinado). */
export function createPaymentsRouter(deps: {
  orders: OrdersService;
  gateway: PaymentGateway;
  authenticate: RequestHandler;
}): Router {
  const { orders, gateway, authenticate } = deps;
  const router = Router();

  router.post('/checkout', authenticate, requireRole('CLIENTE'), async (req, res) => {
    res.status(201).json(await orders.checkout(req.user!.id));
  });

  router.post(
    '/orders/:id/retry',
    authenticate,
    requireRole('CLIENTE'),
    validate(idParamsSchema, 'params'),
    async (req, res) => {
      res.json(await orders.retry(req.user!.id, req.params.id as string));
    },
  );

  router.post('/webhook', async (req, res) => {
    const body = (req.body ?? {}) as { type?: string; data?: { id?: string | number } };
    const queryId = typeof req.query['data.id'] === 'string' ? req.query['data.id'] : undefined;
    const dataId = queryId ?? (body.data?.id !== undefined ? String(body.data.id) : undefined);

    const valid = gateway.verifyWebhook({
      signatureHeader: req.header('x-signature'),
      requestId: req.header('x-request-id'),
      dataId,
    });
    if (!valid) throw new AppError('Assinatura inválida.', 401, 'INVALID_SIGNATURE');

    const type = body.type ?? (typeof req.query.type === 'string' ? req.query.type : undefined);
    if (type === 'payment' && dataId) {
      await orders.handleProviderPayment(dataId);
    }
    res.status(200).json({ received: true });
  });

  return router;
}

export function createOrdersRouter(deps: {
  service: OrdersService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();
  router.use(authenticate, requireRole('CLIENTE'));

  router.get('/', validate(listOrdersQuerySchema, 'query'), async (req, res) => {
    res.json(await service.listMine(req.user!.id, validated<ListOrdersQuery>(req.query)));
  });

  router.get('/:id', validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.getMine(req.user!.id, req.params.id as string));
  });

  router.patch('/:id/cancel', validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.cancelByCustomer(req.user!.id, req.params.id as string));
  });

  return router;
}

/** Pedidos na visão da equipe. Guard por rota (prefixo /staff compartilhado). */
export function createStaffOrdersRouter(deps: {
  service: OrdersService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();
  const guard = [authenticate, requireRole('ATENDENTE', 'ADMIN')];

  router.get('/orders', ...guard, validate(listOrdersQuerySchema, 'query'), async (req, res) => {
    res.json(await service.listStaff(validated<ListOrdersQuery>(req.query)));
  });

  router.get('/orders/:id', ...guard, validate(idParamsSchema, 'params'), async (req, res) => {
    res.json(await service.getStaff(req.params.id as string));
  });

  router.patch(
    '/orders/:id/status',
    ...guard,
    validate(idParamsSchema, 'params'),
    validate(staffOrderStatusSchema),
    async (req, res) => {
      res.json(
        await service.staffSetStatus(req.user!.id, req.params.id as string, req.body, req.ip),
      );
    },
  );

  return router;
}
