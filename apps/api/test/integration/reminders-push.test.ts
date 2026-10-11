import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createLogger } from '../../src/config/logger.js';
import { createSettingsService } from '../../src/config/settings.js';
import type { PushMessage, PushSender } from '../../src/integrations/push/push.js';
import { dispatchPendingPush } from '../../src/modules/notifications/push-dispatch.js';
import { createRemindersService } from '../../src/modules/reminders/reminders.service.js';
import { runSeed } from '../../src/seed/seed.js';
import { prisma, resetDatabase } from '../setup/db.js';

const NOW = new Date('2030-06-03T12:00:00Z');
const logger = createLogger({ LOG_LEVEL: 'silent', NODE_ENV: 'test' });

class FakePush implements PushSender {
  readonly sent: PushMessage[] = [];
  invalid: string[] = [];
  fail = false;

  async send(messages: PushMessage[]): Promise<string[]> {
    if (this.fail) throw new Error('rede');
    this.sent.push(...messages);
    return this.invalid;
  }
}

async function scenario() {
  await runSeed(prisma, { bcryptCost: 4 });
  const customer = await prisma.user.create({
    data: { name: 'Maria', email: 'maria@x.com', role: 'CLIENTE' },
  });
  const vehicle = await prisma.vehicle.create({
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
  const bay = await prisma.bay.findFirstOrThrow({ where: { type: 'WASH' } });
  return { customer, vehicle, bay };
}

describe('lembretes', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  async function appointmentWithService(hoursAhead: number) {
    const { customer, vehicle, bay } = await scenario();
    const service = await prisma.service.findFirstOrThrow({ where: { name: 'Lavagem simples' } });
    const appointment = await prisma.appointment.create({
      data: {
        customerId: customer.id,
        vehicleId: vehicle.id,
        bayId: bay.id,
        startsAt: new Date(NOW.getTime() + hoursAhead * 3_600_000),
        endsAt: new Date(NOW.getTime() + (hoursAhead + 0.5) * 3_600_000),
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
    return { customer, appointment };
  }

  const reminders = () =>
    createRemindersService({
      prisma,
      settings: createSettingsService({ prisma }),
      now: () => NOW,
    });

  it('avisa 24 h antes uma única vez, com texto completo', async () => {
    const { customer } = await appointmentWithService(23.5);
    expect(await reminders().sendAppointmentReminders()).toBe(1);
    expect(await reminders().sendAppointmentReminders()).toBe(0); // deduplicado

    const inbox = await prisma.notification.findMany({ where: { userId: customer.id } });
    expect(inbox).toHaveLength(1);
    expect(inbox[0]?.type).toBe('APPOINTMENT_REMINDER_24H');
    expect(inbox[0]?.body).toMatch(/Lavagem simples/);
    expect(inbox[0]?.body).toMatch(/às \d{2}:\d{2}/);
  });

  it('avisa 2 h antes e ignora agendamentos fora das janelas', async () => {
    await appointmentWithService(1.5);
    expect(await reminders().sendAppointmentReminders()).toBe(1);
    expect((await prisma.notification.findFirstOrThrow()).type).toBe('APPOINTMENT_REMINDER_2H');

    await resetDatabase();
    await appointmentWithService(10); // nem 24 h nem 2 h
    expect(await reminders().sendAppointmentReminders()).toBe(0);
  });

  it('lembrete de manutenção vence em até 7 dias e é enviado uma vez', async () => {
    const { customer, vehicle } = await scenario();
    await prisma.maintenanceReminder.create({
      data: {
        userId: customer.id,
        vehicleId: vehicle.id,
        title: 'Troca de óleo',
        dueDate: new Date(NOW.getTime() + 3 * 24 * 3_600_000),
      },
    });
    await prisma.maintenanceReminder.create({
      data: {
        userId: customer.id,
        vehicleId: vehicle.id,
        title: 'Revisão de freios',
        dueDate: new Date(NOW.getTime() + 60 * 24 * 3_600_000),
      },
    });

    expect(await reminders().sendMaintenanceReminders()).toBe(1);
    expect(await reminders().sendMaintenanceReminders()).toBe(0);
    const note = await prisma.notification.findFirstOrThrow();
    expect(note.type).toBe('MAINTENANCE_REMINDER');
    expect(note.body).toMatch(/Troca de óleo do Fiat Argo/);
  });
});

describe('despacho de push', () => {
  beforeEach(resetDatabase);

  async function pendingNotification() {
    const user = await prisma.user.create({
      data: { name: 'Maria', email: 'maria@x.com', role: 'CLIENTE' },
    });
    await prisma.deviceToken.create({
      data: { userId: user.id, expoPushToken: 'ExponentPushToken[abc]', platform: 'android' },
    });
    await prisma.notification.create({
      data: {
        userId: user.id,
        channel: 'IN_APP',
        type: 'WORK_ORDER_READY',
        title: 'Seu veículo está pronto',
        body: 'Pode retirar na loja.',
      },
    });
    return user;
  }

  it('envia aos aparelhos do usuário e marca como enviada', async () => {
    await pendingNotification();
    const push = new FakePush();
    expect(await dispatchPendingPush(prisma, push, logger)).toBe(1);
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({
      to: 'ExponentPushToken[abc]',
      title: 'Seu veículo está pronto',
    });
    expect((await prisma.notification.findFirstOrThrow()).sentAt).toBeTruthy();
    expect(await dispatchPendingPush(prisma, push, logger)).toBe(0);
  });

  it('mantém pendente quando o envio falha e remove token inválido', async () => {
    await pendingNotification();
    const failing = new FakePush();
    failing.fail = true;
    expect(await dispatchPendingPush(prisma, failing, logger)).toBe(0);
    expect((await prisma.notification.findFirstOrThrow()).sentAt).toBeNull();

    const invalid = new FakePush();
    invalid.invalid = ['ExponentPushToken[abc]'];
    expect(await dispatchPendingPush(prisma, invalid, logger)).toBe(1);
    expect(await prisma.deviceToken.count()).toBe(0);
  });
});
