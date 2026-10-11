import type { Prisma, PrismaClient } from '@prisma/client';
import type { SettingsService } from '../../config/settings.js';
import { notify } from '../../shared/notify.js';

type Client = PrismaClient | Prisma.TransactionClient;

const HOUR = 60 * 60 * 1000;

export interface RemindersDeps {
  prisma: PrismaClient;
  settings: SettingsService;
  now?: () => Date;
}

function spoken(instant: Date, zone: string): string {
  const date = new Intl.DateTimeFormat('pt-BR', {
    timeZone: zone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(instant);
  const time = new Intl.DateTimeFormat('pt-BR', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(instant);
  return `${date}, às ${time}`;
}

export function createRemindersService({
  prisma,
  settings,
  now = () => new Date(),
}: RemindersDeps) {
  /**
   * RF-NOT-01: lembrete 24 h e 2 h antes do agendamento. A janela de 1 h combina com o job de
   * 15 em 15 minutos e a deduplicação por tipo + agendamento garante um único aviso.
   */
  async function sendAppointmentReminders(client: Client = prisma): Promise<number> {
    const config = await settings.get(client);
    const current = now();
    let sent = 0;

    const windows = [
      { hours: 24, type: 'APPOINTMENT_REMINDER_24H', intro: 'Lembrete: seu agendamento é' },
      { hours: 2, type: 'APPOINTMENT_REMINDER_2H', intro: 'Daqui a pouco: seu agendamento é' },
    ] as const;

    for (const { hours, type, intro } of windows) {
      const appointments = await client.appointment.findMany({
        where: {
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
          startsAt: {
            gt: new Date(current.getTime() + (hours - 1) * HOUR),
            lte: new Date(current.getTime() + hours * HOUR),
          },
        },
        include: { items: true },
      });

      for (const appointment of appointments) {
        const already = await client.notification.count({
          where: {
            userId: appointment.customerId,
            type,
            data: { path: ['appointmentId'], equals: appointment.id },
          },
        });
        if (already > 0) continue;

        const services = appointment.items.map((item) => item.serviceName).join(', ');
        await notify(client, {
          userId: appointment.customerId,
          type,
          title: 'Lembrete de agendamento',
          body: `${intro} ${spoken(appointment.startsAt, config.timezone)}: ${services}.`,
          data: { appointmentId: appointment.id },
        });
        sent += 1;
      }
    }
    return sent;
  }

  /** RF-OS-11: avisa até 7 dias antes do prazo de manutenção por data. */
  async function sendMaintenanceReminders(client: Client = prisma): Promise<number> {
    const config = await settings.get(client);
    const limit = new Date(now().getTime() + 7 * 24 * HOUR);
    const due = await client.maintenanceReminder.findMany({
      where: { status: 'PENDING', notifiedAt: null, dueDate: { lte: limit } },
      include: { vehicle: { select: { make: true, model: true } } },
    });

    for (const reminder of due) {
      const when = reminder.dueDate
        ? `vence em ${spoken(reminder.dueDate, config.timezone).split(',')[0]}`
        : 'vence em breve';
      await notify(client, {
        userId: reminder.userId,
        type: 'MAINTENANCE_REMINDER',
        title: 'Hora da manutenção',
        body: `${reminder.title} do ${reminder.vehicle.make} ${reminder.vehicle.model} ${when}. Agende pelo aplicativo.`,
        data: { reminderId: reminder.id },
      });
      await client.maintenanceReminder.update({
        where: { id: reminder.id },
        data: { status: 'SENT', notifiedAt: now() },
      });
    }
    return due.length;
  }

  return { sendAppointmentReminders, sendMaintenanceReminders };
}

export type RemindersService = ReturnType<typeof createRemindersService>;
