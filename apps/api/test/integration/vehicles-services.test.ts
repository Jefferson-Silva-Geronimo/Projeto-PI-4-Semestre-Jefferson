import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { runSeed } from '../../src/seed/seed.js';
import { buildTestApp } from '../setup/app.js';
import { prisma, resetDatabase } from '../setup/db.js';

const { app } = buildTestApp();

async function createUser(role: 'ADMIN' | 'ATENDENTE' | 'TECNICO' | 'CLIENTE', email: string) {
  const bcrypt = (await import('bcryptjs')).default;
  return prisma.user.create({
    data: {
      name: email,
      email,
      role,
      phone: '11999990000',
      passwordHash: await bcrypt.hash('senha-segura-123', 4),
    },
  });
}

async function tokenFor(email: string) {
  const res = await request(app)
    .post('/v1/auth/login')
    .send({ email, password: 'senha-segura-123' });
  return { authorization: `Bearer ${res.body.accessToken as string}` };
}

const vehicle = {
  plate: 'abc-1d23',
  make: 'Fiat',
  model: 'Argo',
  year: 2022,
  color: 'Preto',
  category: 'HATCH',
  odometerKm: 20000,
};

describe('veículos', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('cliente cadastra, lista e edita o próprio veículo', async () => {
    await createUser('CLIENTE', 'a@x.com');
    const auth = await tokenFor('a@x.com');

    const created = await request(app).post('/v1/vehicles').set(auth).send(vehicle);
    expect(created.status).toBe(201);
    expect(created.body.plate).toBe('ABC1D23');

    const list = await request(app).get('/v1/vehicles').set(auth);
    expect(list.body.data).toHaveLength(1);

    const patched = await request(app)
      .patch(`/v1/vehicles/${created.body.id}`)
      .set(auth)
      .send({ color: 'Branco' });
    expect(patched.body.color).toBe('Branco');
  });

  it('rejeita placa inválida e placa repetida na mesma conta', async () => {
    await createUser('CLIENTE', 'a@x.com');
    const auth = await tokenFor('a@x.com');
    const bad = await request(app)
      .post('/v1/vehicles')
      .set(auth)
      .send({ ...vehicle, plate: 'INVALIDA' });
    expect(bad.status).toBe(400);

    await request(app).post('/v1/vehicles').set(auth).send(vehicle);
    const dup = await request(app).post('/v1/vehicles').set(auth).send(vehicle);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('PLATE_ALREADY_REGISTERED');
  });

  it('cliente A não lê, edita nem exclui veículo do cliente B (teste negativo)', async () => {
    await createUser('CLIENTE', 'a@x.com');
    await createUser('CLIENTE', 'b@x.com');
    const authA = await tokenFor('a@x.com');
    const authB = await tokenFor('b@x.com');
    const created = await request(app).post('/v1/vehicles').set(authA).send(vehicle);
    const id = created.body.id as string;

    expect((await request(app).get(`/v1/vehicles/${id}`).set(authB)).status).toBe(404);
    expect(
      (await request(app).patch(`/v1/vehicles/${id}`).set(authB).send({ color: 'Azul' })).status,
    ).toBe(404);
    expect((await request(app).delete(`/v1/vehicles/${id}`).set(authB)).status).toBe(404);
    expect((await request(app).get(`/v1/vehicles/${id}/history`).set(authB)).status).toBe(404);
    expect((await request(app).get('/v1/vehicles').set(authB)).body.data).toHaveLength(0);
  });

  it('mesma placa em outra conta é permitida e fica sinalizada para a equipe', async () => {
    await createUser('CLIENTE', 'a@x.com');
    await createUser('CLIENTE', 'b@x.com');
    await request(app)
      .post('/v1/vehicles')
      .set(await tokenFor('a@x.com'))
      .send(vehicle);
    const second = await request(app)
      .post('/v1/vehicles')
      .set(await tokenFor('b@x.com'))
      .send(vehicle);
    expect(second.status).toBe(201);
    expect(await prisma.auditLog.count({ where: { action: 'VEHICLE_PLATE_SHARED' } })).toBe(1);
  });

  it('km não pode diminuir sem justificativa; com justificativa audita', async () => {
    await createUser('CLIENTE', 'a@x.com');
    const auth = await tokenFor('a@x.com');
    const created = await request(app).post('/v1/vehicles').set(auth).send(vehicle);
    const url = `/v1/vehicles/${created.body.id}`;

    const denied = await request(app).patch(url).set(auth).send({ odometerKm: 100 });
    expect(denied.status).toBe(400);
    expect(denied.body.error.code).toBe('ODOMETER_DECREASE');

    const ok = await request(app)
      .patch(url)
      .set(auth)
      .send({ odometerKm: 100, odometerCorrectionReason: 'Erro de digitação' });
    expect(ok.status).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: 'ODOMETER_CORRECTED' } })).toBe(1);
  });

  it('exclusão: remove sem histórico, bloqueia com atividade aberta e arquiva com histórico', async () => {
    const user = await createUser('CLIENTE', 'a@x.com');
    const auth = await tokenFor('a@x.com');
    const bay = await prisma.bay.create({ data: { name: 'Lavagem 1', type: 'WASH' } });

    const clean = await request(app).post('/v1/vehicles').set(auth).send(vehicle);
    expect((await request(app).delete(`/v1/vehicles/${clean.body.id}`).set(auth)).status).toBe(204);
    expect(await prisma.vehicle.count()).toBe(0);

    const second = await request(app)
      .post('/v1/vehicles')
      .set(auth)
      .send({ ...vehicle, plate: 'XYZ9A87' });
    const appointment = await prisma.appointment.create({
      data: {
        customerId: user.id,
        vehicleId: second.body.id,
        bayId: bay.id,
        startsAt: new Date('2030-01-01T12:00:00Z'),
        endsAt: new Date('2030-01-01T13:00:00Z'),
        durationMinutes: 60,
        totalInCents: 5000,
      },
    });
    const blocked = await request(app).delete(`/v1/vehicles/${second.body.id}`).set(auth);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('VEHICLE_HAS_OPEN_ACTIVITY');

    await prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: 'COMPLETED' },
    });
    expect((await request(app).delete(`/v1/vehicles/${second.body.id}`).set(auth)).status).toBe(
      204,
    );
    const archived = await prisma.vehicle.findUniqueOrThrow({ where: { id: second.body.id } });
    expect(archived.archivedAt).toBeTruthy();
    expect((await request(app).get('/v1/vehicles').set(auth)).body.data).toHaveLength(0);
  });

  it('atendente busca por placa e cadastra no balcão; técnico e cliente não', async () => {
    await createUser('ATENDENTE', 'at@x.com');
    await createUser('TECNICO', 'tec@x.com');
    const customer = await createUser('CLIENTE', 'cli@x.com');

    const auth = await tokenFor('at@x.com');
    const created = await request(app)
      .post(`/v1/staff/customers/${customer.id}/vehicles`)
      .set(auth)
      .send(vehicle);
    expect(created.status).toBe(201);

    const search = await request(app).get('/v1/staff/vehicles?plate=abc1d23').set(auth);
    expect(search.status).toBe(200);
    expect(search.body.data).toHaveLength(1);
    expect(search.body.data[0].user.id).toBe(customer.id);

    expect(
      (
        await request(app)
          .get('/v1/staff/vehicles?plate=ABC1D23')
          .set(await tokenFor('tec@x.com'))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/v1/staff/vehicles?plate=ABC1D23')
          .set(await tokenFor('cli@x.com'))
      ).status,
    ).toBe(403);
  });
});

describe('serviços', () => {
  beforeEach(resetDatabase);

  const newService = {
    name: 'Polimento',
    description: 'Polimento técnico.',
    includes: ['Polimento', 'Cera'],
    category: 'ESTETICA',
    bayType: 'WASH',
    warrantyDays: 0,
    imageUrl: 'https://exemplo.com/polimento.jpg',
    prices: [
      { vehicleCategory: 'HATCH', priceInCents: 30000, durationMinutes: 120 },
      { vehicleCategory: 'SUV', priceInCents: 40000, durationMinutes: 150 },
    ],
  };

  it('catálogo: valor exato com veículo, "a partir de" sem veículo, só ativos', async () => {
    await runSeed(prisma, { bcryptCost: 4 });
    await createUser('CLIENTE', 'cli@x.com');
    const auth = await tokenFor('cli@x.com');

    const generic = await request(app).get('/v1/services?search=lavagem simples').set(auth);
    expect(generic.body.data).toHaveLength(1);
    expect(generic.body.data[0].priceFromInCents).toBe(3000);
    expect(generic.body.data[0].price).toBeNull();

    const forSuv = await request(app)
      .get('/v1/services?search=lavagem simples&vehicleCategory=SUV')
      .set(auth);
    expect(forSuv.body.data[0].price).toEqual({ priceInCents: 6000, durationMinutes: 30 });

    // Higienização não atende moto: não aparece quando o veículo é MOTO.
    const moto = await request(app).get('/v1/services?vehicleCategory=MOTO').set(auth);
    expect(moto.body.data.map((s: { name: string }) => s.name)).not.toContain(
      'Higienização interna',
    );

    const service = await prisma.service.findFirstOrThrow({ where: { name: 'Lavagem simples' } });
    await prisma.service.update({ where: { id: service.id }, data: { active: false } });
    const after = await request(app).get('/v1/services?search=lavagem simples').set(auth);
    expect(after.body.data).toHaveLength(0);
  });

  it('admin cria serviço com matriz, edita preços, inativa e exclui; atendente só consulta', async () => {
    await createUser('ADMIN', 'adm@x.com');
    await createUser('ATENDENTE', 'at@x.com');
    await createUser('CLIENTE', 'cli@x.com');
    const admin = await tokenFor('adm@x.com');

    const created = await request(app).post('/v1/admin/services').set(admin).send(newService);
    expect(created.status).toBe(201);
    expect(created.body.prices).toHaveLength(2);
    const id = created.body.id as string;

    const prices = await request(app)
      .put(`/v1/admin/services/${id}/prices`)
      .set(admin)
      .send({ prices: [{ vehicleCategory: 'SEDAN', priceInCents: 25000, durationMinutes: 90 }] });
    expect(prices.status).toBe(200);
    expect(prices.body.prices).toHaveLength(1);

    const status = await request(app)
      .patch(`/v1/admin/services/${id}/status`)
      .set(admin)
      .send({ active: false });
    expect(status.body.active).toBe(false);

    const attendant = await tokenFor('at@x.com');
    expect((await request(app).get('/v1/admin/services').set(attendant)).status).toBe(200);
    expect(
      (await request(app).post('/v1/admin/services').set(attendant).send(newService)).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/v1/admin/services')
          .set(await tokenFor('cli@x.com'))
      ).status,
    ).toBe(403);

    expect((await request(app).delete(`/v1/admin/services/${id}`).set(admin)).status).toBe(204);
  });

  it('valida preços: duração múltipla de 15, categorias repetidas e URL de imagem', async () => {
    await createUser('ADMIN', 'adm@x.com');
    const admin = await tokenFor('adm@x.com');
    const post = (body: object) => request(app).post('/v1/admin/services').set(admin).send(body);

    expect(
      (
        await post({
          ...newService,
          prices: [{ vehicleCategory: 'HATCH', priceInCents: 1000, durationMinutes: 20 }],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post({
          ...newService,
          prices: [
            { vehicleCategory: 'HATCH', priceInCents: 1000, durationMinutes: 30 },
            { vehicleCategory: 'HATCH', priceInCents: 2000, durationMinutes: 30 },
          ],
        })
      ).status,
    ).toBe(400);
    expect((await post({ ...newService, imageUrl: 'ftp://x/y.png' })).status).toBe(400);
    expect((await post({ ...newService, imageUrl: 'não é url' })).status).toBe(400);
  });

  it('não exclui serviço com histórico (SERVICE_HAS_HISTORY)', async () => {
    await createUser('ADMIN', 'adm@x.com');
    const customer = await createUser('CLIENTE', 'cli@x.com');
    const admin = await tokenFor('adm@x.com');
    const created = await request(app).post('/v1/admin/services').set(admin).send(newService);

    const veh = await prisma.vehicle.create({
      data: {
        userId: customer.id,
        plate: 'ABC1D23',
        make: 'Fiat',
        model: 'Argo',
        year: 2022,
        color: 'Preto',
        category: 'HATCH',
      },
    });
    const bay = await prisma.bay.create({ data: { name: 'Lavagem 1', type: 'WASH' } });
    await prisma.appointment.create({
      data: {
        customerId: customer.id,
        vehicleId: veh.id,
        bayId: bay.id,
        startsAt: new Date('2030-01-01T12:00:00Z'),
        endsAt: new Date('2030-01-01T14:00:00Z'),
        durationMinutes: 120,
        totalInCents: 30000,
        items: {
          create: {
            serviceId: created.body.id,
            serviceName: 'Polimento',
            priceInCents: 30000,
            durationMinutes: 120,
          },
        },
      },
    });

    const res = await request(app).delete(`/v1/admin/services/${created.body.id}`).set(admin);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SERVICE_HAS_HISTORY');
  });
});
