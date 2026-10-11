import type {
  AdminListProductsQuery,
  CreateProductInput,
  ListProductsQuery,
  StockMovementInput,
  UpdateProductInput,
} from '@autocenter/contracts';
import type { Prisma, PrismaClient, Product, ProductFitment } from '@prisma/client';
import { recordAudit } from '../../shared/audit.js';
import { AppError } from '../../shared/errors/AppError.js';
import { pageArgs, toPaginated } from '../../shared/pagination.js';
import { releaseStock, reserveStock } from '../../shared/stock.js';

type ProductWithFitments = Product & { fitments: ProductFitment[] };

const MAX_AVAILABLE = 99;

function toPublic(product: ProductWithFitments) {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    description: product.description,
    brand: product.brand,
    category: product.category,
    priceInCents: product.priceInCents,
    imageUrl: product.imageUrl,
    inStock: product.stock > 0,
    available: Math.min(product.stock, MAX_AVAILABLE),
  };
}

function toAdmin(product: ProductWithFitments) {
  const { fitments, ...rest } = product;
  return {
    ...rest,
    lowStock: product.stock <= product.minStock,
    fitments: fitments.map(({ id, make, model, yearFrom, yearTo }) => ({
      id,
      make,
      model,
      yearFrom,
      yearTo,
    })),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002'
  );
}

export function createProductsService({ prisma }: { prisma: PrismaClient }) {
  const skuTaken = () => new AppError('Já existe um produto com esse SKU.', 409, 'SKU_IN_USE');

  // ----- catálogo (cliente) -----
  async function listActive(userId: string, query: ListProductsQuery) {
    const and: Prisma.ProductWhereInput[] = [];

    if (query.vehicleId) {
      const vehicle = await prisma.vehicle.findFirst({
        where: { id: query.vehicleId, userId, archivedAt: null },
      });
      if (!vehicle) throw new AppError('Veículo não encontrado.', 404, 'NOT_FOUND');
      // Sem compatibilidade cadastrada = universal.
      and.push({
        OR: [
          { fitments: { none: {} } },
          {
            fitments: {
              some: {
                make: { equals: vehicle.make, mode: 'insensitive' },
                AND: [
                  {
                    OR: [
                      { model: null },
                      { model: { equals: vehicle.model, mode: 'insensitive' } },
                    ],
                  },
                  { OR: [{ yearFrom: null }, { yearFrom: { lte: vehicle.year } }] },
                  { OR: [{ yearTo: null }, { yearTo: { gte: vehicle.year } }] },
                ],
              },
            },
          },
        ],
      });
    }

    const where: Prisma.ProductWhereInput = {
      active: true,
      ...(query.category ? { category: query.category } : {}),
      ...(query.brand ? { brand: { equals: query.brand, mode: 'insensitive' } } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(and.length ? { AND: and } : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { fitments: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.product.count({ where }),
    ]);
    return toPaginated(rows.map(toPublic), total, query);
  }

  async function getActive(id: string) {
    const product = await prisma.product.findFirst({
      where: { id, active: true },
      include: { fitments: true },
    });
    if (!product) throw new AppError('Produto não encontrado.', 404, 'NOT_FOUND');
    return toPublic(product);
  }

  // ----- gestão -----
  async function listAdmin(query: AdminListProductsQuery) {
    const where: Prisma.ProductWhereInput = {
      ...(query.active === undefined ? {} : { active: query.active }),
      ...(query.category ? { category: query.category } : {}),
      ...(query.maxStock === undefined ? {} : { stock: { lte: query.maxStock } }),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { fitments: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.product.count({ where }),
    ]);
    return toPaginated(rows.map(toAdmin), total, query);
  }

  async function getAdmin(id: string) {
    const product = await prisma.product.findUnique({ where: { id }, include: { fitments: true } });
    if (!product) throw new AppError('Produto não encontrado.', 404, 'NOT_FOUND');
    return toAdmin(product);
  }

  async function create(input: CreateProductInput, actorId: string) {
    const { fitments, stock, ...data } = input;
    try {
      return await prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: { ...data, stock, ...(fitments ? { fitments: { create: fitments } } : {}) },
          include: { fitments: true },
        });
        if (stock > 0) {
          await tx.stockMovement.create({
            data: {
              productId: product.id,
              delta: stock,
              balanceAfter: stock,
              reason: 'PURCHASE',
              note: 'Estoque inicial',
              createdById: actorId,
            },
          });
        }
        return toAdmin(product);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw skuTaken();
      throw error;
    }
  }

  async function update(id: string, input: UpdateProductInput) {
    await getAdmin(id);
    const { fitments, ...data } = input;
    try {
      return await prisma.$transaction(async (tx) => {
        if (fitments) {
          await tx.productFitment.deleteMany({ where: { productId: id } });
          await tx.productFitment.createMany({
            data: fitments.map((fitment) => ({ ...fitment, productId: id })),
          });
        }
        const product = await tx.product.update({
          where: { id },
          data,
          include: { fitments: true },
        });
        return toAdmin(product);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw skuTaken();
      throw error;
    }
  }

  async function setActive(id: string, active: boolean) {
    await getAdmin(id);
    const product = await prisma.product.update({
      where: { id },
      data: { active },
      include: { fitments: true },
    });
    return toAdmin(product);
  }

  /** BR-21: com vendas ou uso em OS, apenas inativar. */
  async function remove(id: string) {
    await getAdmin(id);
    const [orderItems, workOrderItems] = await Promise.all([
      prisma.orderItem.count({ where: { productId: id } }),
      prisma.workOrderItem.count({ where: { productId: id } }),
    ]);
    if (orderItems + workOrderItems > 0) {
      throw new AppError(
        'O produto possui histórico e não pode ser excluído. Inative-o.',
        409,
        'PRODUCT_HAS_HISTORY',
      );
    }
    await prisma.$transaction([
      prisma.cartItem.deleteMany({ where: { productId: id } }),
      prisma.stockMovement.deleteMany({ where: { productId: id } }),
      prisma.product.delete({ where: { id } }),
    ]);
  }

  /** RF-LOJ-07: entrada, ajuste ou perda, sempre com motivo e saldo posterior no ledger. */
  async function moveStock(id: string, input: StockMovementInput, actorId: string, ip?: string) {
    await getAdmin(id);
    return prisma.$transaction(async (tx) => {
      const change = {
        productId: id,
        quantity: Math.abs(input.quantity),
        reason: input.reason,
        note: input.note,
        actorId,
      } as const;
      const increase =
        input.reason === 'PURCHASE' || (input.reason === 'ADJUSTMENT' && input.quantity > 0);
      if (increase) await releaseStock(tx, change);
      else await reserveStock(tx, change);

      await recordAudit(tx, {
        actorId,
        action: `STOCK_${input.reason}`,
        entityType: 'Product',
        entityId: id,
        after: { quantity: input.quantity },
        reason: input.note,
        ip,
      });
      const product = await tx.product.findUniqueOrThrow({
        where: { id },
        include: { fitments: true },
      });
      return toAdmin(product);
    });
  }

  async function movements(id: string, page: { page: number; pageSize: number }) {
    await getAdmin(id);
    const where = { productId: id };
    const [rows, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...pageArgs(page),
      }),
      prisma.stockMovement.count({ where }),
    ]);
    return toPaginated(rows, total, page);
  }

  return {
    listActive,
    getActive,
    listAdmin,
    getAdmin,
    create,
    update,
    setActive,
    remove,
    moveStock,
    movements,
  };
}

export type ProductsService = ReturnType<typeof createProductsService>;
