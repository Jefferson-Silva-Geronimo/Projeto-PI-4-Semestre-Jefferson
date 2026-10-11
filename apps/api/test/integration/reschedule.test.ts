import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { runSeed } from '../../src/seed/seed.js';
import { buildTestApp } from '../setup/app.js';
import { prisma, resetDatabase } from '../setup/db.js';

const ZONE = 'America/Sao_Paulo';
const { app } = buildTestApp();

function nextMonday(minDays = 7): DateTime {
  let day = DateTime.now().setZone(ZONE).plus({ days: minDays }).startOf('day');
  while (day.weekday !== 1) day = day.plus({ days: 1 });
  return day;
}

const at = (day: DateTime, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return day.set({ hour: h, minute: m }).toUTC().toISO()!;
};

async function user(email: string) {
  return prisma.user.create({
    data: {
      name: email,
      email,
      role: 'CLIENTE',
      passwordHash: await bcrypt.hash('senha-segura-123', 4),
    },
  });
}

async function auth(email: string) {
  const res = await request(app)
    .post('/v1/auth/login')
    .send({ email, password: 'senha-segura-123' });
  return { authorization: `Bearer ${res.body.accessToken as string}` };
}

let seq = 0;
async function vehicle(userId: string) {
  seq += 1;
  return prisma.vehicle.create({
    data: {
      userId,
      plate: `RSC1${String.fromCharCode(65 + (seq % 26))}${String(seq % 100).padStart(2, '0')}`,
      make: 'Fiat',
      model: 'Argo',
      year: 2022,
      color: 'Preto',
      category: 'HATCH',
    },
  });
}

describe('remarcação', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  async function booked() {
    await runSeed(prisma, { bcryptCost: 4 });
    const owner = await user('dono@x.com');
    const car = await vehicle(owner.id);
    const service = await prisma.service.findFirstOrThrow({ where: { name: 'Lavagem simples' } });
    const headers = await auth('dono@x.com');
    const monday = nextMonday();
    const created = await request(app)
      .post('/v1/appointments')
      .set(headers)
      .send({ vehicleId: car.id, serviceIds: [service.id], startsAt: at(monday, '09:00') });
    return { owner, car, service, headers, monday, appointment: created.body as { id: string } };
  }

  it('move para outro horário mantendo serviços e preços', async () => {
    const { headers, monday, appointment } = await booked();
    const res = await request(app)
      .patch(`/v1/appointments/${appointment.id}/reschedule`)
      .set(headers)
      .send({ startsAt: at(monday, '14:00') });

    expect(res.status).toBe(200);
    expect(new Date(res.body.startsAt).toISOString()).toBe(
      new Date(at(monday, '14:00')).toISOString(),
    );
    expect(res.body.items).toHaveLength(1);
    expect(res.body.totalInCents).toBe(4000);
    expect(res.body.bay).toBeUndefined(); // cliente não vê o box
    expect(await prisma.appointment.count()).toBe(1);
  });

  it('permite remarcar para um horário que sobrepõe o próprio agendamento', async () => {
    const { headers, monday, appointment } = await booked();
    const res = await request(app)
      .patch(`/v1/appointments/${appointment.id}/reschedule`)
      .set(headers)
      .send({ startsAt: at(monday, '09:30') });
    expect(res.status).toBe(200);
  });

  it('rejeita horário inválido sem perder o agendamento original', async () => {
    const { headers, monday, appointment } = await booked();
    const res = await request(app)
      .patch(`/v1/appointments/${appointment.id}/reschedule`)
      .set(headers)
      .send({ startsAt: at(monday, '12:00') }); // almoço
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLOT_UNAVAILABLE');

    const kept = await prisma.appointment.findUniqueOrThrow({ where: { id: appointment.id } });
    expect(kept.startsAt.toISOString()).toBe(new Date(at(monday, '09:00')).toISOString());
    expect(kept.status).toBe('CONFIRMED');
  });

  it('outro cliente não remarca; cancelado não remarca', async () => {
    const { headers, monday, appointment } = await booked();
    await user('outro@x.com');
    const other = await auth('outro@x.com');
    const stolen = await request(app)
      .patch(`/v1/appointments/${appointment.id}/reschedule`)
      .set(other)
      .send({ startsAt: at(monday, '15:00') });
    expect(stolen.status).toBe(404);

    await request(app).patch(`/v1/appointments/${appointment.id}/cancel`).set(headers).send({});
    const again = await request(app)
      .patch(`/v1/appointments/${appointment.id}/reschedule`)
      .set(headers)
      .send({ startsAt: at(monday, '15:00') });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_APPOINTMENT_TRANSITION');
  });

  it('respeita a janela de cancelamento do cliente', async () => {
    const { owner, car, service, headers, monday } = await booked();
    const bay = await prisma.bay.findFirstOrThrow({ where: { type: 'WASH' } });
    const soon = await prisma.appointment.create({
      data: {
        customerId: owner.id,
        vehicleId: car.id,
        bayId: bay.id,
        startsAt: new Date(Date.now() + 60 * 60_000),
        endsAt: new Date(Date.now() + 90 * 60_000),
        durationMinutes: 30,
        totalInCents: 4000,
        status: 'CONFIRMED',
        items: {
          create: {
            serviceId: service.id,
            serviceName: service.name,
            priceInCents: 4000,
            durationMinutes: 30,
          },
        },
      },
    });
    const res = await request(app)
      .patch(`/v1/appointments/${soon.id}/reschedule`)
      .set(headers)
      .send({ startsAt: at(monday, '16:00') });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANCEL_WINDOW_CLOSED');
  });
});
