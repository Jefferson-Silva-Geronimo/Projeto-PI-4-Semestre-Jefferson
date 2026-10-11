import { DateTime } from 'luxon';

/** Início do dia local (como instante UTC) para `YYYY-MM-DD` no fuso informado. */
export function localDayStart(date: string, zone: string): DateTime {
  const day = DateTime.fromISO(date, { zone }).startOf('day');
  if (!day.isValid) throw new Error(`Data inválida: ${date}`);
  return day;
}

/** 0 = domingo ... 6 = sábado (luxon usa 1 = segunda ... 7 = domingo). */
export function weekdayIndex(day: DateTime): number {
  return day.weekday % 7;
}

/** Combina o dia local com `HH:mm` e devolve o instante UTC. */
export function atLocalTime(dayStart: DateTime, time: string): Date {
  const [hour, minute] = time.split(':').map(Number);
  return dayStart.set({ hour: hour ?? 0, minute: minute ?? 0 }).toJSDate();
}

export function toLocalDate(instant: Date, zone: string): string {
  const value = DateTime.fromJSDate(instant, { zone }).toISODate();
  if (!value) throw new Error('Instante inválido.');
  return value;
}
