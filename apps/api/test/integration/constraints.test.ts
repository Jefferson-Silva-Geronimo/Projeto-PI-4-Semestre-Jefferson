import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDatabase } from '../setup/db.js';

async function seedBase() {
  const user = await prisma.user.create({ data: { name: 'Cliente', email: 'c@ex.com' } });
  const vehicle = await prisma.vehicle.create({
    data: {
      userId: user.id,
      plate: 'ABC1D23',
      make: 'Fiat',
      model: 'Argo',
      year: 2022,
      color: 'Preto',
      category: 'HATCH',
    },
  });
  const bay = await prisma.bay.create({ data: { name: 'Lavagem 1', type: 'WASH' } });
  return { user, vehicle, bay };
}

function appointmentData(
  base: Awaited<ReturnType<typeof seedBase>>,
  startsAt: string,
  endsAt: string,
  status: 'SCHEDULED' | 'CANCELLED' = 'SCHEDULED',
) {
  return {
    customerId: base.user.id,
    vehicleId: base.vehicle.id,
    bayId: base.bay.id,
    startsAt: new Date(startsAt),
    endsAt: new Date(endsAt),
    durationMinutes: 60,
    totalInCents: 5000,
    status,
  };
}

describe('restrições do banco', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('impede agendamentos sobrepostos no mesmo box (EXCLUDE)', async () => {
    const base = await seedBase();
    await prisma.appointment.create({
      data: appointmentData(base, '2026-11-02T12:00:00Z', '2026-11-02T13:00:00Z'),
    });

    await expect(
      prisma.appointment.create({
        data: appointmentData(base, '2026-11-02T12:30:00Z', '2026-11-02T13:30:00Z'),
      }),
    ).rejects.toThrow();
  });

  it('permite horários adjacentes e sobreposição com cancelado', async () => {
    const base = await seedBase();
    await prisma.appointment.create({
      data: appointmentData(base, '2026-11-02T12:00:00Z', '2026-11-02T13:00:00Z'),
    });
    await expect(
      prisma.appointment.create({
        data: appointmentData(base, '2026-11-02T13:00:00Z', '2026-11-02T14:00:00Z'),
      }),
    ).resolves.toBeTruthy();
    await expect(
      prisma.appointment.create({
        data: appointmentData(base, '2026-11-02T12:00:00Z', '2026-11-02T13:00:00Z', 'CANCELLED'),
      }),
    ).resolves.toBeTruthy();
  });

  it('rejeita estoque negativo', async () => {
    await expect(
      prisma.product.create({
        data: { sku: 'OL-1', name: 'Óleo', description: 'x', priceInCents: 1000, stock: -1 },
      }),
    ).rejects.toThrow();
  });

  it('rejeita placa fora do padrão', async () => {
    const user = await prisma.user.create({ data: { name: 'A', email: 'a@ex.com' } });
    await expect(
      prisma.vehicle.create({
        data: {
          userId: user.id,
          plate: 'INVALIDA',
          make: 'x',
          model: 'y',
          year: 2020,
          color: 'azul',
          category: 'SEDAN',
        },
      }),
    ).rejects.toThrow();
  });

  it('pagamento exige exatamente um alvo (pedido OU OS)', async () => {
    await expect(
      prisma.payment.create({
        data: {
          provider: 'MANUAL',
          amountInCents: 100,
          externalReference: 'ref-sem-alvo',
        },
      }),
    ).rejects.toThrow();
  });
});
