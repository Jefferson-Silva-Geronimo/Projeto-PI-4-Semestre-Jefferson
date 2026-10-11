import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createSettingsService } from '../../src/config/settings.js';
import { createSchedulingService } from '../../src/modules/scheduling/scheduling.service.js';
import { runSeed } from '../../src/seed/seed.js';
import { buildTestApp } from '../setup/app.js';
import { prisma, resetDatabase } from '../setup/db.js';

const ZONE = 'America/Sao_Paulo';
const { app } = buildTestApp();
const PASSWORD = 'senha-segura-123';

/** Próxima segunda-feira daqui a ≥ 7 dias (sempre dia útil, dentro do horizonte de 30 dias). */
function nextMonday(minDays = 7): DateTime {
  let day = DateTime.now().setZone(ZONE).plus({ days: minDays }).startOf('day');
  while (day.weekday !== 1) day = day.plus({ days: 1 });
  return day;
}

const at = (day: DateTime, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return day.set({ hour: h, minute: m }).toUTC().toISO()!;
};

async function createUser(role: 'ADMIN' | 'ATENDENTE' | 'TECNICO' | 'CLIENTE', email: string) {
  return prisma.user.create({
    data: {
      name: email,
      email,
      role,
      phone: '11999990000',
      passwordHash: await bcrypt.hash(PASSWORD, 4),
    },
  });
}

async function login(email: string) {
  const res = await request(app).post('/v1/auth/login').send({ email, password: PASSWORD });
  return { authorization: `Bearer ${res.body.accessToken as string}` };
}

let plateSeq = 0;
async function createVehicle(userId: string, category: 'HATCH' | 'SEDAN' | 'SUV' = 'HATCH') {
  plateSeq += 1;
  return prisma.vehicle.create({
    data: {
      userId,
      plate: `ABC1${String.fromCharCode(65 + (plateSeq % 26))}${String(plateSeq % 100).padStart(2, '0')}`,
      make: 'Fiat',
      model: 'Argo',
      year: 2022,
      color: 'Preto',
      category,
    },
  });
}

const serviceByName = (name: string) => prisma.service.findFirstOrThrow({ where: { name } });

async function setup() {
  await runSeed(prisma, { bcryptCost: 4 });
  const customer = await createUser('CLIENTE', 'cli@x.com');
  const vehicle = await createVehicle(customer.id);
  const simple = await serviceByName('Lavagem simples');
  return { customer, vehicle, simple, auth: await login('cli@x.com') };
}

describe('agenda por box', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('calcula horários do dia respeitando expediente e almoço', async () => {
    const { vehicle, simple, auth } = await setup();
    const monday = nextMonday();
    const res = await request(app)
      .get(
        `/v1/availability?vehicleId=${vehicle.id}&serviceIds=${simple.id}&date=${monday.toISODate()}`,
      )
      .set(auth);
    expect(res.status).toBe(200);
    expect(res.body.durationMinutes).toBe(30);
    expect(res.body.totalInCents).toBe(4000);
    const times = (res.body.slots as string[]).map((s) =>
      DateTime.fromISO(s).setZone(ZONE).toFormat('HH:mm'),
    );
    expect(times[0]).toBe('08:00');
    expect(times).not.toContain('12:00');
    expect(times).not.toContain('12:30');
    expect(times).toContain('13:00');
    expect(times.at(-1)).toBe('17:30');
  });

  it('domingo (fechado) não tem horários', async () => {
    const { vehicle, simple, auth } = await setup();
    let sunday = nextMonday().plus({ days: 6 });
    if (sunday.weekday !== 7) sunday = sunday.plus({ days: 7 - sunday.weekday });
    const res = await request(app)
      .get(
        `/v1/availability?vehicleId=${vehicle.id}&serviceIds=${simple.id}&date=${sunday.toISODate()}`,
      )
      .set(auth);
    expect(res.body.slots).toEqual([]);
  });

  it('reserva, congela preço/duração e não revela o box ao cliente', async () => {
    const { vehicle, simple, auth } = await setup();
    const startsAt = at(nextMonday(), '09:00');
    const res = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({ vehicleId: vehicle.id, serviceIds: [simple.id], startsAt });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('CONFIRMED');
    expect(res.body.bay).toBeUndefined();
    expect(res.body.bayId).toBeDefined();
    expect(res.body.items[0]).toMatchObject({ serviceName: 'Lavagem simples', priceInCents: 4000 });

    // Mudar o preço depois não altera o agendamento (BR-02).
    await prisma.servicePrice.updateMany({ data: { priceInCents: 9999 } });
    const again = await request(app).get(`/v1/appointments/${res.body.id}`).set(auth);
    expect(again.body.totalInCents).toBe(4000);
  });

  it('rejeita horário fora da grade ou no passado (SLOT_UNAVAILABLE)', async () => {
    const { vehicle, simple, auth } = await setup();
    const monday = nextMonday();
    for (const startsAt of [at(monday, '09:10'), at(monday, '12:00'), at(monday, '07:00')]) {
      const res = await request(app)
        .post('/v1/appointments')
        .set(auth)
        .send({ vehicleId: vehicle.id, serviceIds: [simple.id], startsAt });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('SLOT_UNAVAILABLE');
    }
    const past = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({
        vehicleId: vehicle.id,
        serviceIds: [simple.id],
        startsAt: DateTime.now().minus({ days: 1 }).toUTC().toISO(),
      });
    expect(past.status).toBe(409);
  });

  it('50 reservas paralelas no mesmo horário: exatamente N sucessos (N = boxes livres)', async () => {
    await runSeed(prisma, { bcryptCost: 4 });
    const simple = await serviceByName('Lavagem simples');
    const startsAt = at(nextMonday(), '10:00');

    const hash = await bcrypt.hash(PASSWORD, 4);
    const customers = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        prisma.user.create({
          data: { name: `c${i}`, email: `c${i}@x.com`, role: 'CLIENTE', passwordHash: hash },
        }),
      ),
    );
    const vehicles = await Promise.all(customers.map((c) => createVehicle(c.id, 'SEDAN')));
    const tokens = await Promise.all(customers.map((c) => login(c.email!)));

    const results = await Promise.all(
      vehicles.map((vehicle, i) =>
        request(app)
          .post('/v1/appointments')
          .set(tokens[i]!)
          .send({ vehicleId: vehicle.id, serviceIds: [simple.id], startsAt }),
      ),
    );

    const created = results.filter((r) => r.status === 201);
    const refused = results.filter((r) => r.status !== 201);
    // 3 boxes WASH: exatamente 3 agendamentos, os demais SLOT_UNAVAILABLE.
    expect(created).toHaveLength(3);
    expect(refused.every((r) => r.body.error.code === 'SLOT_UNAVAILABLE')).toBe(true);
    expect(await prisma.appointment.count()).toBe(3);

    const bays = await prisma.appointment.findMany({ select: { bayId: true } });
    expect(new Set(bays.map((b) => b.bayId)).size).toBe(3);
  });

  it('aplica buffer entre carros em box único', async () => {
    await runSeed(prisma, { bcryptCost: 4 });
    const customer = await createUser('CLIENTE', 'cli@x.com');
    const vehicle = await createVehicle(customer.id);
    const alignment = await serviceByName('Alinhamento e balanceamento'); // 60 min, 1 box
    const auth = await login('cli@x.com');
    const monday = nextMonday();

    const first = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({ vehicleId: vehicle.id, serviceIds: [alignment.id], startsAt: at(monday, '09:00') });
    expect(first.status).toBe(201);

    const other = await createUser('CLIENTE', 'outro@x.com');
    const otherVehicle = await createVehicle(other.id);
    const res = await request(app)
      .get(
        `/v1/availability?vehicleId=${otherVehicle.id}&serviceIds=${alignment.id}&date=${monday.toISODate()}`,
      )
      .set(await login('outro@x.com'));
    const times = (res.body.slots as string[]).map((s) =>
      DateTime.fromISO(s).setZone(ZONE).toFormat('HH:mm'),
    );
    // 08:00–09:00 + buffer (09:10) invade o agendamento das 09:00; o seguinte só após 10:10.
    for (const blocked of ['08:00', '08:30', '09:00', '09:30', '10:00']) {
      expect(times).not.toContain(blocked);
    }
    expect(times).toContain('10:30');
  });

  it('VEHICLE_BUSY, INCOMPATIBLE_SERVICES e TOO_MANY_ACTIVE_APPOINTMENTS', async () => {
    const { vehicle, simple, auth } = await setup();
    const monday = nextMonday();
    const oil = await serviceByName('Troca de óleo e filtro'); // LIFT

    const first = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({ vehicleId: vehicle.id, serviceIds: [simple.id], startsAt: at(monday, '09:00') });
    expect(first.status).toBe(201);

    const busy = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({ vehicleId: vehicle.id, serviceIds: [simple.id], startsAt: at(monday, '09:00') });
    expect(busy.status).toBe(409);
    expect(busy.body.error.code).toBe('VEHICLE_BUSY');

    const incompatible = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({
        vehicleId: vehicle.id,
        serviceIds: [simple.id, oil.id],
        startsAt: at(monday, '14:00'),
      });
    expect(incompatible.status).toBe(422);
    expect(incompatible.body.error.code).toBe('INCOMPATIBLE_SERVICES');

    await prisma.setting.update({ where: { key: 'maxActiveAppointments' }, data: { value: 1 } });
    const limit = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({ vehicleId: vehicle.id, serviceIds: [simple.id], startsAt: at(monday, '15:00') });
    expect(limit.status).toBe(409);
    expect(limit.body.error.code).toBe('TOO_MANY_ACTIVE_APPOINTMENTS');
  });

  it('duração soma os serviços e arredonda ao passo', async () => {
    const { vehicle, simple, auth } = await setup();
    const complete = await serviceByName('Lavagem completa + cera'); // hatch: 60
    const res = await request(app)
      .get(
        `/v1/availability?vehicleId=${vehicle.id}&serviceIds=${simple.id},${complete.id}&date=${nextMonday().toISODate()}`,
      )
      .set(auth);
    expect(res.body.durationMinutes).toBe(90); // 30 + 60
    expect(res.body.totalInCents).toBe(4000 + 9000);
  });

  it('cliente não vê nem cancela agendamento de outro (teste negativo)', async () => {
    const { vehicle, simple, auth } = await setup();
    const created = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({
        vehicleId: vehicle.id,
        serviceIds: [simple.id],
        startsAt: at(nextMonday(), '09:00'),
      });

    await createUser('CLIENTE', 'b@x.com');
    const authB = await login('b@x.com');
    const id = created.body.id as string;
    expect((await request(app).get(`/v1/appointments/${id}`).set(authB)).status).toBe(404);
    expect(
      (await request(app).patch(`/v1/appointments/${id}/cancel`).set(authB).send({})).status,
    ).toBe(404);
    expect((await request(app).get('/v1/appointments').set(authB)).body.data).toHaveLength(0);

    // Veículo de outro cliente não pode ser usado para agendar.
    const stolen = await request(app)
      .post('/v1/appointments')
      .set(authB)
      .send({
        vehicleId: vehicle.id,
        serviceIds: [simple.id],
        startsAt: at(nextMonday(), '10:00'),
      });
    expect(stolen.status).toBe(404);
  });

  it('cancelamento: libera o horário e respeita a janela de 2 h', async () => {
    const { customer, vehicle, simple, auth } = await setup();
    const created = await request(app)
      .post('/v1/appointments')
      .set(auth)
      .send({
        vehicleId: vehicle.id,
        serviceIds: [simple.id],
        startsAt: at(nextMonday(), '09:00'),
      });
    const cancelled = await request(app)
      .patch(`/v1/appointments/${created.body.id}/cancel`)
      .set(auth)
      .send({ reason: 'Imprevisto' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('CANCELLED');

    const again = await request(app)
      .patch(`/v1/appointments/${created.body.id}/cancel`)
      .set(auth)
      .send({});
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_APPOINTMENT_TRANSITION');

    // Dentro da janela: agendamento começa em 1 h.
    const bay = await prisma.bay.findFirstOrThrow({ where: { type: 'WASH' } });
    const soon = await prisma.appointment.create({
      data: {
        customerId: customer.id,
        vehicleId: vehicle.id,
        bayId: bay.id,
        startsAt: new Date(Date.now() + 60 * 60_000),
        endsAt: new Date(Date.now() + 90 * 60_000),
        durationMinutes: 30,
        totalInCents: 4000,
        status: 'CONFIRMED',
      },
    });
    await prisma.setting.update({ where: { key: 'timezone' }, data: { value: ZONE } });
    const late = await request(app).patch(`/v1/appointments/${soon.id}/cancel`).set(auth).send({});
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('CANCEL_WINDOW_CLOSED');
  });

  it('equipe: agenda do dia, cria no balcão, confirma e cancela com motivo', async () => {
    const { customer, vehicle, simple } = await setup();
    await createUser('ATENDENTE', 'at@x.com');
    await createUser('TECNICO', 'tec@x.com');
    const staff = await login('at@x.com');
    const monday = nextMonday();

    const created = await request(app)
      .post('/v1/staff/appointments')
      .set(staff)
      .send({
        customerId: customer.id,
        vehicleId: vehicle.id,
        serviceIds: [simple.id],
        startsAt: at(monday, '09:00'),
        source: 'PHONE',
      });
    expect(created.status).toBe(201);
    expect(created.body.bay.name).toBeTruthy();
    expect(created.body.source).toBe('PHONE');

    const detail = await request(app).get(`/v1/staff/appointments/${created.body.id}`).set(staff);
    expect(detail.status).toBe(200);
    expect(detail.body.customer.id).toBe(customer.id);
    expect(
      (
        await request(app)
          .get(`/v1/staff/appointments/${created.body.id}`)
          .set(await login('cli@x.com'))
      ).status,
    ).toBe(403);

    const agenda = await request(app)
      .get(`/v1/staff/appointments?date=${monday.toISODate()}`)
      .set(staff);
    expect(agenda.body.data).toHaveLength(1);

    const noReason = await request(app)
      .patch(`/v1/staff/appointments/${created.body.id}/status`)
      .set(staff)
      .send({ status: 'CANCELLED' });
    expect(noReason.status).toBe(400);

    const tooEarly = await request(app)
      .patch(`/v1/staff/appointments/${created.body.id}/status`)
      .set(staff)
      .send({ status: 'NO_SHOW' });
    expect(tooEarly.status).toBe(409);

    const cancelled = await request(app)
      .patch(`/v1/staff/appointments/${created.body.id}/status`)
      .set(staff)
      .send({ status: 'CANCELLED', reason: 'Cliente pediu por telefone' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    expect(await prisma.auditLog.count({ where: { action: 'APPOINTMENT_CANCELLED' } })).toBe(1);

    // Técnico e cliente não acessam a agenda da equipe.
    expect(
      (
        await request(app)
          .get(`/v1/staff/appointments?date=${monday.toISODate()}`)
          .set(await login('tec@x.com'))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/v1/staff/appointments?date=${monday.toISODate()}`)
          .set(await login('cli@x.com'))
      ).status,
    ).toBe(403);
  });

  it('job marca no-show após a tolerância e mantém os demais', async () => {
    const { customer, vehicle } = await setup();
    const bay = await prisma.bay.findFirstOrThrow({ where: { type: 'WASH' } });
    const base = Date.parse('2030-06-03T15:00:00Z');
    const make = (offsetMin: number, status: 'CONFIRMED' | 'SCHEDULED') =>
      prisma.appointment.create({
        data: {
          customerId: customer.id,
          vehicleId: vehicle.id,
          bayId: bay.id,
          startsAt: new Date(base + offsetMin * 60_000),
          endsAt: new Date(base + (offsetMin + 30) * 60_000),
          durationMinutes: 30,
          totalInCents: 4000,
          status,
        },
      });
    const late = await make(0, 'CONFIRMED');
    const recent = await make(60, 'CONFIRMED');
    const unconfirmed = await make(120, 'SCHEDULED');

    const service = createSchedulingService({
      prisma,
      settings: createSettingsService({ prisma }),
      // 40 min após o início do primeiro; tolerância padrão é 30 min.
      now: () => new Date(base + 40 * 60_000 + 60 * 60_000 * 0),
    });
    const count = await service.markNoShows();
    expect(count).toBe(1);

    const statuses = Object.fromEntries(
      (await prisma.appointment.findMany()).map((a) => [a.id, a.status]),
    );
    expect(statuses[late.id]).toBe('NO_SHOW');
    expect(statuses[recent.id]).toBe('CONFIRMED');
    expect(statuses[unconfirmed.id]).toBe('SCHEDULED');
  });
});

describe('configuração da agenda (admin)', () => {
  beforeEach(resetDatabase);

  it('data fechada zera os horários; horários inválidos são rejeitados; só admin', async () => {
    const { vehicle, simple, auth } = await setup();
    await createUser('ADMIN', 'adm@x.com');
    const admin = await login('adm@x.com');
    const monday = nextMonday();

    const exception = await request(app)
      .post('/v1/admin/schedule-exceptions')
      .set(admin)
      .send({ date: monday.toISODate(), reason: 'Feriado local' });
    expect(exception.status).toBe(201);

    const res = await request(app)
      .get(
        `/v1/availability?vehicleId=${vehicle.id}&serviceIds=${simple.id}&date=${monday.toISODate()}`,
      )
      .set(auth);
    expect(res.body.slots).toEqual([]);

    const invalid = await request(app)
      .put('/v1/admin/business-hours')
      .set(admin)
      .send({
        hours: [{ weekday: 1, isOpen: true, opensAt: '18:00', closesAt: '08:00' }],
      });
    expect(invalid.status).toBe(400);

    expect((await request(app).get('/v1/admin/bays').set(auth)).status).toBe(403);
    expect((await request(app).get('/v1/admin/settings').set(auth)).status).toBe(403);

    const settings = await request(app)
      .put('/v1/admin/settings')
      .set(admin)
      .send({ bufferMinutes: 15, storePhone: '11 4000-0000' });
    expect(settings.status).toBe(200);
    expect(settings.body.bufferMinutes).toBe(15);
    expect(await prisma.auditLog.count({ where: { action: 'SETTINGS_CHANGED' } })).toBe(1);
  });

  it('box inativo deixa de gerar horários; box com histórico não é excluído', async () => {
    const { customer, vehicle, simple, auth } = await setup();
    await createUser('ADMIN', 'adm@x.com');
    const admin = await login('adm@x.com');
    const monday = nextMonday();

    const bays = await prisma.bay.findMany({ where: { type: 'ALIGNMENT' } });
    const alignment = await serviceByName('Alinhamento e balanceamento');
    await request(app).patch(`/v1/admin/bays/${bays[0]!.id}`).set(admin).send({ active: false });
    const res = await request(app)
      .get(
        `/v1/availability?vehicleId=${vehicle.id}&serviceIds=${alignment.id}&date=${monday.toISODate()}`,
      )
      .set(auth);
    expect(res.body.slots).toEqual([]);

    const washBay = await prisma.bay.findFirstOrThrow({ where: { type: 'WASH' } });
    await prisma.appointment.create({
      data: {
        customerId: customer.id,
        vehicleId: vehicle.id,
        bayId: washBay.id,
        startsAt: new Date('2030-01-01T12:00:00Z'),
        endsAt: new Date('2030-01-01T12:30:00Z'),
        durationMinutes: 30,
        totalInCents: 4000,
        items: {
          create: {
            serviceId: simple.id,
            serviceName: simple.name,
            priceInCents: 4000,
            durationMinutes: 30,
          },
        },
      },
    });
    const del = await request(app).delete(`/v1/admin/bays/${washBay.id}`).set(admin);
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('BAY_HAS_HISTORY');
  });
});
