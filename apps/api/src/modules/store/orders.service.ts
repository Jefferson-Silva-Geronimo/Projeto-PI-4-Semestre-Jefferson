import type { ListOrdersQuery, StaffOrderStatusInput } from '@autocenter/contracts';
import type { Order, OrderItem, Payment, Prisma, PrismaClient } from '@prisma/client';
import type { Logger } from 'pino';
import type { SettingsService } from '../../config/settings.js';
import type { PaymentGateway } from '../../integrations/payments/gateway.js';
import { recordAudit } from '../../shared/audit.js';
import { AppError } from '../../shared/errors/AppError.js';
import { notify } from '../../shared/notify.js';
import { pageArgs, toPaginated } from '../../shared/pagination.js';
import { withRetry } from '../../shared/retry.js';
import { releaseStock, reserveStock } from '../../shared/stock.js';
import {
  assertOrderTransition,
  assertPaymentTransition,
  canTransition,
  paymentTransitions,
  type PaymentState,
} from '../../shared/state-machines.js';

type Tx = Prisma.TransactionClient;
type OrderWithRelations = Order & { items: OrderItem[]; payments: Payment[] };

const include = {
  items: { orderBy: { productName: 'asc' } },
  payments: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.OrderInclude;

export interface OrdersDeps {
  prisma: PrismaClient;
  settings: SettingsService;
  gateway: PaymentGateway;
  logger: Logger;
  now?: () => Date;
}

/** Status do provedor → status interno do pagamento. `null` = sem ação (ex.: pending). */
function mapProviderStatus(status: string): PaymentState | null {
  switch (status) {
    case 'approved':
      return 'APPROVED';
    case 'rejected':
      return 'REJECTED';
    case 'cancelled':
      return 'CANCELLED';
    case 'refunded':
    case 'charged_back':
      return 'REFUNDED';
    default:
      return null;
  }
}

function mapMethod(type: string | null): 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'OTHER' {
  if (type === 'bank_transfer' || type === 'pix') return 'PIX';
  if (type === 'credit_card') return 'CREDIT_CARD';
  if (type === 'debit_card') return 'DEBIT_CARD';
  return 'OTHER';
}

export function createOrdersService({
  prisma,
  settings,
  gateway,
  logger,
  now = () => new Date(),
}: OrdersDeps) {
  function toDto(order: OrderWithRelations) {
    const current = now();
    const pending = order.status === 'PENDING_PAYMENT';
    return {
      id: order.id,
      status: order.status,
      totalInCents: order.totalInCents,
      expiresAt: order.expiresAt,
      createdAt: order.createdAt,
      readyAt: order.readyAt,
      completedAt: order.completedAt,
      // Pode retomar o pagamento enquanto não expirar.
      canRetryPayment: pending && !!order.expiresAt && order.expiresAt > current,
      items: order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        imageUrl: item.imageUrl,
        unitPriceInCents: item.unitPriceInCents,
        quantity: item.quantity,
        subtotalInCents: item.subtotalInCents,
      })),
      payments: order.payments.map((payment) => ({
        id: payment.id,
        status: payment.status,
        method: payment.method,
        amountInCents: payment.amountInCents,
        paidAt: payment.paidAt,
      })),
    };
  }

  async function loadOwned(userId: string, id: string): Promise<OrderWithRelations> {
    const order = await prisma.order.findFirst({ where: { id, userId }, include });
    if (!order) throw new AppError('Pedido não encontrado.', 404, 'NOT_FOUND');
    return order;
  }

  /**
   * Fecha um pedido pendente devolvendo a reserva. Condicional por status: seguro contra corrida
   * entre expiração, cancelamento e webhook (só um deles vence).
   */
  async function closePending(
    tx: Tx,
    orderId: string,
    target: 'CANCELLED' | 'EXPIRED',
    paymentTarget: PaymentState = 'CANCELLED',
  ): Promise<boolean> {
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: 'PENDING_PAYMENT' },
      data: { status: target },
    });
    if (claimed.count !== 1) return false;

    const items = await tx.orderItem.findMany({ where: { orderId } });
    for (const item of items) {
      await releaseStock(tx, {
        productId: item.productId,
        quantity: item.quantity,
        reason: 'SALE_RELEASE',
        refType: 'ORDER',
        refId: orderId,
      });
    }
    await tx.payment.updateMany({
      where: { orderId, status: 'PENDING' },
      data: { status: paymentTarget },
    });
    return true;
  }

  // ---------- checkout ----------

  async function checkout(userId: string) {
    const config = await settings.get();
    const created = await withRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const cart = await tx.cart.findUnique({
            where: { userId },
            include: { items: { include: { product: true } } },
          });
          if (!cart || cart.items.length === 0) {
            throw new AppError('Seu carrinho está vazio.', 400, 'EMPTY_CART');
          }
          for (const item of cart.items) {
            if (!item.product.active) {
              throw new AppError(
                `${item.product.name} não está mais disponível.`,
                409,
                'PRODUCT_UNAVAILABLE',
                { productId: item.productId },
              );
            }
          }

          // Preço e total SEMPRE do servidor.
          const total = cart.items.reduce(
            (sum, item) => sum + item.product.priceInCents * item.quantity,
            0,
          );
          const expiresAt = new Date(now().getTime() + config.orderTtlMinutes * 60_000);

          const order = await tx.order.create({
            data: {
              userId,
              status: 'PENDING_PAYMENT',
              totalInCents: total,
              expiresAt,
              items: {
                create: cart.items.map((item) => ({
                  productId: item.productId,
                  sku: item.product.sku,
                  productName: item.product.name,
                  imageUrl: item.product.imageUrl,
                  unitPriceInCents: item.product.priceInCents,
                  quantity: item.quantity,
                  subtotalInCents: item.product.priceInCents * item.quantity,
                })),
              },
            },
          });
          for (const item of cart.items) {
            await reserveStock(tx, {
              productId: item.productId,
              quantity: item.quantity,
              reason: 'SALE_RESERVE',
              refType: 'ORDER',
              refId: order.id,
              actorId: userId,
            });
          }
          const payment = await tx.payment.create({
            data: {
              orderId: order.id,
              provider: 'MERCADO_PAGO',
              status: 'PENDING',
              amountInCents: total,
              externalReference: `order-${order.id}`,
            },
          });
          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
          return { order, payment, items: cart.items };
        },
        { isolationLevel: 'Serializable' },
      ),
    );

    try {
      const preference = await gateway.createPreference({
        orderId: created.order.id,
        externalReference: created.payment.externalReference,
        expiresAt: created.order.expiresAt!,
        items: created.items.map((item) => ({
          title: item.product.name,
          quantity: item.quantity,
          unitPriceInCents: item.product.priceInCents,
        })),
      });
      await prisma.payment.update({
        where: { id: created.payment.id },
        data: { preferenceId: preference.preferenceId },
      });
      return {
        orderId: created.order.id,
        initPoint: preference.initPoint,
        expiresAt: created.order.expiresAt,
        totalInCents: created.order.totalInCents,
      };
    } catch (error) {
      // Falha ao criar a preferência: devolve estoque e cancela (cancelReservedCheckout).
      await prisma.$transaction((tx) => closePending(tx, created.order.id, 'CANCELLED'));
      if (error instanceof AppError) throw error;
      logger.error({ err: error, orderId: created.order.id }, 'Falha ao criar preferência');
      throw new AppError(
        'Não foi possível iniciar o pagamento. Tente novamente.',
        502,
        'PAYMENT_GATEWAY_ERROR',
      );
    }
  }

  /** F4: retoma o pagamento de um pedido pendente e ainda não expirado. */
  async function retry(userId: string, orderId: string) {
    const order = await loadOwned(userId, orderId);
    if (order.status !== 'PENDING_PAYMENT') {
      throw new AppError('Este pedido não aguarda pagamento.', 409, 'ORDER_NOT_PENDING');
    }
    if (!order.expiresAt || order.expiresAt <= now()) {
      throw new AppError('O prazo para pagar este pedido terminou.', 409, 'ORDER_EXPIRED');
    }
    const payment = order.payments.find((p) => p.status === 'PENDING');
    if (!payment) throw new AppError('Pagamento não encontrado.', 409, 'ORDER_NOT_PENDING');

    try {
      const preference = await gateway.createPreference({
        orderId,
        externalReference: payment.externalReference,
        expiresAt: order.expiresAt,
        items: order.items.map((item) => ({
          title: item.productName,
          quantity: item.quantity,
          unitPriceInCents: item.unitPriceInCents,
        })),
      });
      await prisma.payment.update({
        where: { id: payment.id },
        data: { preferenceId: preference.preferenceId },
      });
      return { orderId, initPoint: preference.initPoint, expiresAt: order.expiresAt };
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.error({ err: error, orderId }, 'Falha ao retomar pagamento');
      throw new AppError(
        'Não foi possível iniciar o pagamento. Tente novamente.',
        502,
        'PAYMENT_GATEWAY_ERROR',
      );
    }
  }

  async function cancelByCustomer(userId: string, orderId: string) {
    await loadOwned(userId, orderId);
    const closed = await prisma.$transaction((tx) => closePending(tx, orderId, 'CANCELLED'));
    if (!closed) {
      throw new AppError(
        'Só é possível cancelar pedidos aguardando pagamento.',
        409,
        'INVALID_ORDER_TRANSITION',
      );
    }
    return toDto(await loadOwned(userId, orderId));
  }

  // ---------- consultas ----------

  async function listMine(userId: string, query: ListOrdersQuery) {
    const where: Prisma.OrderWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.order.count({ where }),
    ]);
    return toPaginated(rows.map(toDto), total, query);
  }

  async function getMine(userId: string, id: string) {
    return toDto(await loadOwned(userId, id));
  }

  async function listStaff(query: ListOrdersQuery) {
    const where: Prisma.OrderWhereInput = query.status ? { status: query.status } : {};
    const [rows, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: { ...include, user: { select: { id: true, name: true, phone: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.order.count({ where }),
    ]);
    return toPaginated(
      rows.map((row) => ({ ...toDto(row), customer: row.user })),
      total,
      query,
    );
  }

  async function getStaff(id: string) {
    const order = await prisma.order.findUnique({
      where: { id },
      include: { ...include, user: { select: { id: true, name: true, phone: true } } },
    });
    if (!order) throw new AppError('Pedido não encontrado.', 404, 'NOT_FOUND');
    return { ...toDto(order), customer: order.user };
  }

  // ---------- operação ----------

  async function staffSetStatus(
    actorId: string,
    id: string,
    input: StaffOrderStatusInput,
    ip?: string,
  ) {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id } });
      if (!order) throw new AppError('Pedido não encontrado.', 404, 'NOT_FOUND');
      assertOrderTransition(order.status, input.status);

      const data: Prisma.OrderUpdateInput = { status: input.status };
      if (input.status === 'READY_FOR_PICKUP') data.readyAt = now();
      if (input.status === 'COMPLETED') data.completedAt = now();

      if (input.status === 'CANCELLED') {
        const items = await tx.orderItem.findMany({ where: { orderId: id } });
        for (const item of items) {
          await releaseStock(tx, {
            productId: item.productId,
            quantity: item.quantity,
            reason: 'RETURN',
            refType: 'ORDER',
            refId: id,
            actorId,
          });
        }
      }
      await tx.order.update({ where: { id }, data });
      await recordAudit(tx, {
        actorId,
        action: `ORDER_${input.status}`,
        entityType: 'Order',
        entityId: id,
        before: { status: order.status },
        after: { status: input.status },
        reason: input.reason,
        ip,
      });

      if (input.status === 'READY_FOR_PICKUP') {
        await notify(tx, {
          userId: order.userId,
          type: 'ORDER_READY',
          title: 'Pedido pronto para retirada',
          body: 'Seu pedido já pode ser retirado na loja.',
          data: { orderId: id },
        });
      }
    });
    return getStaff(id);
  }

  // ---------- webhook (BR-20) ----------

  /**
   * Sincroniza um pagamento do provedor. Idempotente: repetir a mesma notificação não muda nada,
   * e uma notificação `pending` atrasada nunca rebaixa um pagamento já decidido.
   */
  async function handleProviderPayment(providerPaymentId: string): Promise<'applied' | 'ignored'> {
    const info = await gateway.getPayment(providerPaymentId);
    if (!info.externalReference) return 'ignored';

    const payment = await prisma.payment.findUnique({
      where: { externalReference: info.externalReference },
    });
    if (!payment?.orderId) return 'ignored';

    // Confere o valor em centavos antes de qualquer efeito.
    if (info.amountInCents !== payment.amountInCents) {
      await recordAudit(prisma, {
        action: 'PAYMENT_AMOUNT_MISMATCH',
        entityType: 'Payment',
        entityId: payment.id,
        after: { expected: payment.amountInCents, received: info.amountInCents },
      });
      return 'ignored';
    }

    const target = mapProviderStatus(info.status);
    if (!target) return 'ignored';
    if (payment.status === target) return 'ignored';
    if (!canTransition(paymentTransitions, payment.status as PaymentState, target)) {
      return 'ignored';
    }

    const orderId = payment.orderId;
    return prisma.$transaction(async (tx) => {
      // Reivindicação condicional pelo status lido: uma única entrega vence a corrida.
      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: payment.status },
        data: {
          status: target,
          providerPaymentId: info.id,
          providerStatus: info.status,
          method: mapMethod(info.methodType),
          ...(target === 'APPROVED' ? { paidAt: now() } : {}),
        },
      });
      if (claimed.count !== 1) return 'ignored';
      assertPaymentTransition(payment.status, target);

      const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });

      if (target === 'APPROVED') {
        if (order.status === 'PENDING_PAYMENT') {
          assertOrderTransition(order.status, 'CONFIRMED');
          await tx.order.update({ where: { id: orderId }, data: { status: 'CONFIRMED' } });
          await notify(tx, {
            userId: order.userId,
            type: 'ORDER_CONFIRMED',
            title: 'Pedido confirmado',
            body: 'Recebemos o pagamento do seu pedido. Avisaremos quando estiver pronto.',
            data: { orderId },
          });
        } else if (order.status === 'EXPIRED' || order.status === 'CANCELLED') {
          // Pagamento aprovado depois do vencimento: tenta reservar de novo.
          try {
            const items = await tx.orderItem.findMany({ where: { orderId } });
            for (const item of items) {
              await reserveStock(tx, {
                productId: item.productId,
                quantity: item.quantity,
                reason: 'SALE_RESERVE',
                refType: 'ORDER',
                refId: orderId,
              });
            }
            await tx.order.update({ where: { id: orderId }, data: { status: 'CONFIRMED' } });
          } catch {
            await recordAudit(tx, {
              action: 'PAYMENT_APPROVED_AFTER_EXPIRY',
              entityType: 'Order',
              entityId: orderId,
              reason: 'Pagamento aprovado sem estoque disponível; reembolso manual necessário.',
            });
          }
        }
      } else if (target === 'REJECTED' || target === 'CANCELLED') {
        if (order.status === 'PENDING_PAYMENT') {
          // Pagamento já foi marcado acima; fecha o pedido e devolve a reserva.
          await closePending(tx, orderId, 'CANCELLED', target);
        }
      } else if (target === 'REFUNDED') {
        if (order.status !== 'CANCELLED' && order.status !== 'COMPLETED') {
          await tx.order.update({ where: { id: orderId }, data: { status: 'CANCELLED' } });
        }
        // Estoque NÃO volta automaticamente: decisão manual (BR-20).
        await recordAudit(tx, {
          action: 'PAYMENT_REFUNDED_BY_PROVIDER',
          entityType: 'Order',
          entityId: orderId,
          reason: 'Estorno/chargeback no provedor; avaliar devolução manual de estoque.',
        });
      }
      return 'applied';
    });
  }

  // ---------- job ----------

  /** F3: pedidos pendentes vencidos viram EXPIRED e liberam a reserva. */
  async function expirePending(client: PrismaClient | Tx = prisma): Promise<number> {
    const due = await client.order.findMany({
      where: { status: 'PENDING_PAYMENT', expiresAt: { lte: now() } },
      select: { id: true },
      take: 200,
    });
    // Dentro de um job já há transação; fora dele cada pedido ganha a sua.
    const inTransaction = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
      '$transaction' in client ? client.$transaction(fn) : fn(client);

    let expired = 0;
    for (const { id } of due) {
      if (await inTransaction((tx) => closePending(tx, id, 'EXPIRED'))) expired += 1;
    }
    return expired;
  }

  return {
    checkout,
    retry,
    cancelByCustomer,
    listMine,
    getMine,
    listStaff,
    getStaff,
    staffSetStatus,
    handleProviderPayment,
    expirePending,
  };
}

export type OrdersService = ReturnType<typeof createOrdersService>;
