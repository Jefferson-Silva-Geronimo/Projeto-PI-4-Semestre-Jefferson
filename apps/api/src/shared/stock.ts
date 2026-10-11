import type { Prisma, StockReason } from '@prisma/client';
import { AppError } from './errors/AppError.js';

interface StockChange {
  productId: string;
  quantity: number;
  reason: StockReason;
  refType?: 'ORDER' | 'WORK_ORDER';
  refId?: string;
  note?: string;
  actorId?: string | null;
}

async function recordMovement(
  tx: Prisma.TransactionClient,
  change: StockChange,
  delta: number,
): Promise<void> {
  const product = await tx.product.findUniqueOrThrow({
    where: { id: change.productId },
    select: { stock: true },
  });
  await tx.stockMovement.create({
    data: {
      productId: change.productId,
      delta,
      balanceAfter: product.stock,
      reason: change.reason,
      refType: change.refType,
      refId: change.refId,
      note: change.note,
      createdById: change.actorId ?? null,
    },
  });
}

/**
 * Baixa o estoque com UPDATE condicional (stock >= quantidade): atômico, nunca fica negativo.
 * Compartilhado por loja (reserva) e ordem de serviço (peça usada).
 */
export async function reserveStock(tx: Prisma.TransactionClient, change: StockChange) {
  const result = await tx.product.updateMany({
    where: { id: change.productId, stock: { gte: change.quantity } },
    data: { stock: { decrement: change.quantity } },
  });
  if (result.count !== 1) {
    throw new AppError('Estoque insuficiente para essa quantidade.', 409, 'INSUFFICIENT_STOCK', {
      productId: change.productId,
    });
  }
  await recordMovement(tx, change, -change.quantity);
}

/** Devolve ao estoque (cancelamento, recusa, remoção de item) com ledger. */
export async function releaseStock(tx: Prisma.TransactionClient, change: StockChange) {
  await tx.product.update({
    where: { id: change.productId },
    data: { stock: { increment: change.quantity } },
  });
  await recordMovement(tx, change, change.quantity);
}
