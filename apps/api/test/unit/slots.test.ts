import { describe, expect, it } from 'vitest';
import {
  computeSlots,
  isBayFree,
  pickBay,
  roundUpToStep,
  type BayAvailability,
} from '../../src/modules/scheduling/slots.js';
import {
  appointmentTransitions,
  canTransition,
  orderTransitions,
  paymentTransitions,
  workOrderTransitions,
} from '../../src/shared/state-machines.js';

// Dia local = 2026-11-02 (segunda) no fuso -03:00, expressado em UTC.
const at = (hhmm: string) => new Date(`2026-11-02T${hhmm}:00-03:00`);
const dayStart = at('00:00');
const farPast = new Date('2020-01-01T00:00:00Z');
const farFuture = new Date('2030-01-01T00:00:00Z');

function bay(partial: Partial<BayAvailability> = {}): BayAvailability {
  return {
    bayId: 'b1',
    sortOrder: 1,
    windows: [
      { start: at('08:00'), end: at('12:00') },
      { start: at('13:00'), end: at('18:00') },
    ],
    busy: [],
    ...partial,
  };
}

const base = {
  durationMinutes: 60,
  stepMinutes: 30,
  bufferMinutes: 10,
  dayStart,
  earliest: farPast,
  latest: farFuture,
};

const hhmm = (d: Date) =>
  new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(d);

describe('computeSlots', () => {
  it('respeita o expediente e o intervalo de almoço', () => {
    const slots = computeSlots({ ...base, bays: [bay()] }).map(hhmm);
    expect(slots[0]).toBe('08:00');
    expect(slots).toContain('11:00'); // termina 12:00, cabe
    expect(slots).not.toContain('11:30'); // invadiria o almoço
    expect(slots).not.toContain('12:00');
    expect(slots).toContain('13:00');
    expect(slots.at(-1)).toBe('17:00'); // 17:00 + 60 = 18:00
  });

  it('não oferece horário cujo buffer invade o próximo agendamento', () => {
    const b = bay({ busy: [{ start: at('09:00'), end: at('10:00') }] });
    const slots = computeSlots({ ...base, bays: [b] }).map(hhmm);
    // 08:00–09:00(+10min) encosta no início das 09:00 → bloqueado pelo buffer
    expect(slots).not.toContain('08:00');
    expect(slots).not.toContain('09:00');
    expect(slots).not.toContain('09:30');
    expect(slots).not.toContain('10:00'); // 10:00 < 10:00+10min de buffer
    expect(slots).toContain('10:30');
  });

  it('une boxes: horário ocupado em um box continua livre em outro', () => {
    const busy = bay({ bayId: 'b1', busy: [{ start: at('09:00'), end: at('10:00') }] });
    const free = bay({ bayId: 'b2', sortOrder: 2 });
    const slots = computeSlots({ ...base, bays: [busy, free] }).map(hhmm);
    expect(slots).toContain('09:00');
    expect(new Set(slots).size).toBe(slots.length);
  });

  it('respeita antecedência mínima e horizonte', () => {
    const slots = computeSlots({
      ...base,
      bays: [bay()],
      earliest: at('10:15'),
      latest: at('14:00'),
    }).map(hhmm);
    expect(slots[0]).toBe('10:30');
    expect(slots.at(-1)).toBe('14:00');
  });

  it('remove horários em que o veículo já tem agendamento', () => {
    const slots = computeSlots({
      ...base,
      bays: [bay()],
      vehicleBusy: [{ start: at('09:00'), end: at('10:00') }],
    }).map(hhmm);
    expect(slots).not.toContain('08:30');
    expect(slots).not.toContain('09:00');
    expect(slots).toContain('10:00');
  });

  it('alinha o primeiro horário ao passo quando o expediente começa fora dele', () => {
    const b = bay({ windows: [{ start: at('08:10'), end: at('10:00') }] });
    const slots = computeSlots({ ...base, durationMinutes: 30, bays: [b] }).map(hhmm);
    expect(slots[0]).toBe('08:30');
  });

  it('retorna vazio sem boxes ou com serviço maior que a janela', () => {
    expect(computeSlots({ ...base, bays: [] })).toEqual([]);
    expect(computeSlots({ ...base, durationMinutes: 600, bays: [bay()] })).toEqual([]);
  });
});

describe('isBayFree / pickBay', () => {
  it('permite agendamentos adjacentes quando o buffer é zero', () => {
    const b = bay({ busy: [{ start: at('09:00'), end: at('10:00') }] });
    expect(isBayFree(b, at('10:00'), 60, 0)).toBe(true);
    expect(isBayFree(b, at('10:00'), 60, 10)).toBe(false);
  });

  it('escolhe o box menos ocupado e desempata pela ordem', () => {
    const heavy = bay({
      bayId: 'heavy',
      sortOrder: 1,
      busy: [{ start: at('08:00'), end: at('09:00') }],
    });
    const light = bay({ bayId: 'light', sortOrder: 2 });
    expect(pickBay([heavy, light], at('14:00'), 60, 10)?.bayId).toBe('light');

    const tieA = bay({ bayId: 'a', sortOrder: 2 });
    const tieB = bay({ bayId: 'b', sortOrder: 1 });
    expect(pickBay([tieA, tieB], at('14:00'), 60, 10)?.bayId).toBe('b');
  });

  it('retorna null quando nenhum box está livre', () => {
    const b = bay({ busy: [{ start: at('14:00'), end: at('15:00') }] });
    expect(pickBay([b], at('14:00'), 60, 10)).toBeNull();
  });
});

describe('roundUpToStep', () => {
  it.each([
    [25, 30, 30],
    [30, 30, 30],
    [31, 30, 60],
    [90, 30, 90],
  ])('%i min com passo %i → %i', (minutes, step, expected) => {
    expect(roundUpToStep(minutes, step)).toBe(expected);
  });
});

describe('máquinas de estado', () => {
  const tables = {
    appointment: appointmentTransitions,
    workOrder: workOrderTransitions,
    order: orderTransitions,
    payment: paymentTransitions,
  } as const;

  it.each(Object.entries(tables))('%s: percorre todas as combinações', (_name, table) => {
    const states = Object.keys(table) as string[];
    for (const from of states) {
      for (const to of states) {
        const expected = (table as Record<string, string[]>)[from]!.includes(to);
        expect(canTransition(table as Record<string, string[]>, from, to)).toBe(expected);
      }
    }
  });

  it.each(Object.entries(tables))('%s: estados finais não têm saída', (_name, table) => {
    const finals = [
      'COMPLETED',
      'DELIVERED',
      'CANCELLED',
      'NO_SHOW',
      'EXPIRED',
      'REJECTED',
      'REFUNDED',
    ];
    for (const [state, targets] of Object.entries(table as Record<string, string[]>)) {
      // COMPLETED de pedido é final; APPROVED de pagamento ainda pode ser REFUNDED.
      if (finals.includes(state)) expect(targets).toEqual([]);
    }
  });

  it('nenhuma transição aponta para estado inexistente', () => {
    for (const table of Object.values(tables)) {
      const states = new Set(Object.keys(table));
      for (const targets of Object.values(table as Record<string, string[]>)) {
        for (const target of targets) expect(states.has(target)).toBe(true);
      }
    }
  });
});
