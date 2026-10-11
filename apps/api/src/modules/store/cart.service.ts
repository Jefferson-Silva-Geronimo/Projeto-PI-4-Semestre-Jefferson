import type { AddCartItemInput, UpdateCartItemInput } from '@autocenter/contracts';
import type { PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError.js';

const MAX_PER_ITEM = 99;

export function createCartService({ prisma }: { prisma: PrismaClient }) {
  async function ensureCart(userId: string) {
    return prisma.cart.upsert({ where: { userId }, update: {}, create: { userId } });
  }

  async function view(userId: string) {
    const cart = await prisma.cart.findUnique({
      where: { userId },
      include: {
        items: { include: { product: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      },
    });
    const items = (cart?.items ?? []).map((item) => {
      const { product } = item;
      const purchasable = product.active && product.stock >= item.quantity;
      return {
        id: item.id,
        productId: product.id,
        name: product.name,
        imageUrl: product.imageUrl,
        unitPriceInCents: product.priceInCents,
        quantity: item.quantity,
        subtotalInCents: product.priceInCents * item.quantity,
        available: Math.min(product.stock, MAX_PER_ITEM),
        // Item que não pode ser comprado agora (inativo ou sem saldo).
        purchasable,
      };
    });
    return {
      items,
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      totalInCents: items.reduce((sum, item) => sum + item.subtotalInCents, 0),
    };
  }

  async function addItem(userId: string, input: AddCartItemInput) {
    const product = await prisma.product.findFirst({
      where: { id: input.productId, active: true },
    });
    if (!product) throw new AppError('Produto não encontrado.', 404, 'NOT_FOUND');

    const cart = await ensureCart(userId);
    const existing = await prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId: product.id } },
    });
    const quantity = (existing?.quantity ?? 0) + input.quantity;
    if (quantity > MAX_PER_ITEM) {
      throw new AppError(
        `O limite é de ${MAX_PER_ITEM} unidades por produto.`,
        400,
        'QUANTITY_LIMIT_EXCEEDED',
      );
    }
    if (quantity > product.stock) {
      throw new AppError('Estoque insuficiente para essa quantidade.', 409, 'INSUFFICIENT_STOCK', {
        available: product.stock,
      });
    }

    await prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId: product.id } },
      update: { quantity },
      create: { cartId: cart.id, productId: product.id, quantity },
    });
    return view(userId);
  }

  async function findOwnedItem(userId: string, itemId: string) {
    const item = await prisma.cartItem.findFirst({
      where: { id: itemId, cart: { userId } },
      include: { product: true },
    });
    if (!item) throw new AppError('Item não encontrado.', 404, 'NOT_FOUND');
    return item;
  }

  async function updateItem(userId: string, itemId: string, input: UpdateCartItemInput) {
    const item = await findOwnedItem(userId, itemId);
    if (input.quantity > item.product.stock) {
      throw new AppError('Estoque insuficiente para essa quantidade.', 409, 'INSUFFICIENT_STOCK', {
        available: item.product.stock,
      });
    }
    await prisma.cartItem.update({ where: { id: itemId }, data: { quantity: input.quantity } });
    return view(userId);
  }

  async function removeItem(userId: string, itemId: string) {
    await findOwnedItem(userId, itemId);
    await prisma.cartItem.delete({ where: { id: itemId } });
    return view(userId);
  }

  async function clear(userId: string) {
    await prisma.cartItem.deleteMany({ where: { cart: { userId } } });
    return view(userId);
  }

  return { view, addItem, updateItem, removeItem, clear };
}

export type CartService = ReturnType<typeof createCartService>;
