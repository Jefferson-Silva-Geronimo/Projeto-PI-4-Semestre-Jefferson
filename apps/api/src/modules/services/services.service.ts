import type {
  CreateServiceInput,
  ListServicesQuery,
  SetServicePricesInput,
  UpdateServiceInput,
  VehicleCategory,
} from '@autocenter/contracts';
import type { Prisma, PrismaClient, Service, ServicePrice } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError.js';
import { pageArgs, toPaginated } from '../../shared/pagination.js';

type ServiceWithPrices = Service & { prices: ServicePrice[] };

function toPublic(service: ServiceWithPrices, vehicleCategory?: VehicleCategory) {
  const { prices, ...rest } = service;
  const exact = vehicleCategory ? prices.find((p) => p.vehicleCategory === vehicleCategory) : null;
  const cheapest = prices.length > 0 ? Math.min(...prices.map((p) => p.priceInCents)) : null;
  return {
    ...rest,
    // Com o veículo escolhido: valor exato; sem ele: "a partir de" (RF-SRV-02).
    price: exact
      ? { priceInCents: exact.priceInCents, durationMinutes: exact.durationMinutes }
      : null,
    priceFromInCents: cheapest,
  };
}

function toAdmin(service: ServiceWithPrices) {
  const { prices, ...rest } = service;
  return {
    ...rest,
    prices: prices.map(({ vehicleCategory, priceInCents, durationMinutes }) => ({
      vehicleCategory,
      priceInCents,
      durationMinutes,
    })),
  };
}

export function createServicesService({ prisma }: { prisma: PrismaClient }) {
  async function listActive(query: ListServicesQuery) {
    const where: Prisma.ServiceWhereInput = {
      active: true,
      ...(query.category ? { category: query.category } : {}),
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
      // Só serviços que atendem a categoria do veículo informado.
      ...(query.vehicleCategory
        ? { prices: { some: { vehicleCategory: query.vehicleCategory } } }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.service.findMany({
        where,
        include: { prices: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.service.count({ where }),
    ]);
    return toPaginated(
      rows.map((row) => toPublic(row, query.vehicleCategory)),
      total,
      query,
    );
  }

  async function getActive(id: string, vehicleCategory?: VehicleCategory) {
    const service = await prisma.service.findFirst({
      where: { id, active: true },
      include: { prices: true },
    });
    if (!service) throw new AppError('Serviço não encontrado.', 404, 'NOT_FOUND');
    return toPublic(service, vehicleCategory);
  }

  async function listAll(query: ListServicesQuery) {
    const where: Prisma.ServiceWhereInput = {
      ...(query.category ? { category: query.category } : {}),
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.service.findMany({
        where,
        include: { prices: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.service.count({ where }),
    ]);
    return toPaginated(rows.map(toAdmin), total, query);
  }

  async function getAny(id: string) {
    const service = await prisma.service.findUnique({ where: { id }, include: { prices: true } });
    if (!service) throw new AppError('Serviço não encontrado.', 404, 'NOT_FOUND');
    return toAdmin(service);
  }

  async function create(input: CreateServiceInput) {
    const { prices, ...data } = input;
    const created = await prisma.service.create({
      data: { ...data, prices: { create: prices } },
      include: { prices: true },
    });
    return toAdmin(created);
  }

  async function update(id: string, input: UpdateServiceInput) {
    await getAny(id);
    const updated = await prisma.service.update({
      where: { id },
      data: input,
      include: { prices: true },
    });
    return toAdmin(updated);
  }

  async function setActive(id: string, active: boolean) {
    await getAny(id);
    const updated = await prisma.service.update({
      where: { id },
      data: { active },
      include: { prices: true },
    });
    return toAdmin(updated);
  }

  /** Substitui a matriz inteira de preços; agendamentos já feitos mantêm o snapshot (BR-02). */
  async function setPrices(id: string, input: SetServicePricesInput) {
    await getAny(id);
    await prisma.$transaction([
      prisma.servicePrice.deleteMany({ where: { serviceId: id } }),
      prisma.servicePrice.createMany({
        data: input.prices.map((price) => ({ ...price, serviceId: id })),
      }),
    ]);
    return getAny(id);
  }

  /** BR-21: com histórico, só inativar. */
  async function remove(id: string): Promise<void> {
    await getAny(id);
    const [appointmentItems, workOrderItems] = await Promise.all([
      prisma.appointmentItem.count({ where: { serviceId: id } }),
      prisma.workOrderItem.count({ where: { serviceId: id } }),
    ]);
    if (appointmentItems + workOrderItems > 0) {
      throw new AppError(
        'O serviço possui histórico e não pode ser excluído. Inative-o.',
        409,
        'SERVICE_HAS_HISTORY',
      );
    }
    await prisma.service.delete({ where: { id } });
  }

  return { listActive, getActive, listAll, getAny, create, update, setActive, setPrices, remove };
}

export type ServicesService = ReturnType<typeof createServicesService>;
