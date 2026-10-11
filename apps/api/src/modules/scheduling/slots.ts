// Cálculo puro de disponibilidade (B7): sem banco, sem relógio global — tudo entra por parâmetro.

export interface Interval {
  start: Date;
  end: Date;
}

export interface BayAvailability {
  bayId: string;
  sortOrder: number;
  /** Janelas de funcionamento do dia (já sem almoço). */
  windows: Interval[];
  /** Ocupações reais (agendamentos ativos), sem o buffer. */
  busy: Interval[];
}

const MINUTE = 60_000;

const overlaps = (a: Interval, b: Interval): boolean => a.start < b.end && b.start < a.end;

/**
 * BR-03/BR-06: o intervalo `[início, fim + buffer)` não pode sobrepor `[início, fim + buffer)`
 * de outro agendamento, e o serviço precisa caber inteiro numa janela de funcionamento.
 */
export function isBayFree(
  bay: BayAvailability,
  start: Date,
  durationMinutes: number,
  bufferMinutes: number,
): boolean {
  const end = new Date(start.getTime() + durationMinutes * MINUTE);
  const fits = bay.windows.some((window) => window.start <= start && end <= window.end);
  if (!fits) return false;

  const candidate: Interval = { start, end: new Date(end.getTime() + bufferMinutes * MINUTE) };
  return !bay.busy.some((busy) =>
    overlaps(candidate, {
      start: busy.start,
      end: new Date(busy.end.getTime() + bufferMinutes * MINUTE),
    }),
  );
}

export interface SlotOptions {
  bays: BayAvailability[];
  durationMinutes: number;
  stepMinutes: number;
  bufferMinutes: number;
  /** Meia-noite local do dia consultado (âncora do alinhamento ao passo). */
  dayStart: Date;
  earliest: Date;
  latest: Date;
  /** Agendamentos ativos do veículo (BR-07): horários sobrepostos são removidos. */
  vehicleBusy?: Interval[];
}

/** Instantes livres (união de todos os boxes), ordenados e sem duplicatas. */
export function computeSlots(options: SlotOptions): Date[] {
  const { bays, durationMinutes, stepMinutes, bufferMinutes, dayStart, earliest, latest } = options;
  const stepMs = stepMinutes * MINUTE;
  const durationMs = durationMinutes * MINUTE;
  const found = new Map<number, Date>();

  for (const bay of bays) {
    for (const window of bay.windows) {
      const offset = window.start.getTime() - dayStart.getTime();
      let t = dayStart.getTime() + Math.ceil(offset / stepMs) * stepMs;

      for (; t + durationMs <= window.end.getTime(); t += stepMs) {
        const start = new Date(t);
        if (start < earliest || start > latest) continue;
        if (found.has(t)) continue;
        if (!isBayFree(bay, start, durationMinutes, bufferMinutes)) continue;

        const own: Interval = { start, end: new Date(t + durationMs) };
        if (options.vehicleBusy?.some((busy) => overlaps(own, busy))) continue;

        found.set(t, start);
      }
    }
  }

  return [...found.values()].sort((a, b) => a.getTime() - b.getTime());
}

/** BR-06: entre os boxes livres, o de menor ocupação no dia; empate pela ordem. */
export function pickBay(
  bays: BayAvailability[],
  start: Date,
  durationMinutes: number,
  bufferMinutes: number,
): BayAvailability | null {
  const occupied = (bay: BayAvailability) =>
    bay.busy.reduce((sum, busy) => sum + (busy.end.getTime() - busy.start.getTime()), 0);

  const free = bays.filter((bay) => isBayFree(bay, start, durationMinutes, bufferMinutes));
  free.sort((a, b) => occupied(a) - occupied(b) || a.sortOrder - b.sortOrder);
  return free[0] ?? null;
}

/** Arredonda `minutes` para cima ao múltiplo de `step` (BR-03). */
export function roundUpToStep(minutes: number, step: number): number {
  return Math.ceil(minutes / step) * step;
}

/**
 * Walk-in (BR-12): primeiro instante a partir de `from` em que algum box compatível fica livre.
 * Os candidatos são `from` e o fim (+ buffer) de cada ocupação.
 */
export function earliestStart(options: {
  bays: BayAvailability[];
  from: Date;
  durationMinutes: number;
  bufferMinutes: number;
  vehicleBusy?: Interval[];
}): Date | null {
  const { bays, from, durationMinutes, bufferMinutes, vehicleBusy = [] } = options;
  const candidates = new Map<number, Date>([[from.getTime(), from]]);
  for (const bay of bays) {
    for (const busy of bay.busy) {
      const t = busy.end.getTime() + bufferMinutes * MINUTE;
      if (t > from.getTime()) candidates.set(t, new Date(t));
    }
    for (const window of bay.windows) {
      if (window.start > from) candidates.set(window.start.getTime(), window.start);
    }
  }

  const sorted = [...candidates.values()].sort((a, b) => a.getTime() - b.getTime());
  for (const start of sorted) {
    const own: Interval = { start, end: new Date(start.getTime() + durationMinutes * MINUTE) };
    if (vehicleBusy.some((busy) => overlaps(own, busy))) continue;
    if (bays.some((bay) => isBayFree(bay, start, durationMinutes, bufferMinutes))) return start;
  }
  return null;
}
