import { describe, expect, it } from 'vitest';
import { plateSchema, vehicleInputSchema } from '../src/index.js';

describe('plateSchema', () => {
  it.each([
    ['ABC1234', 'ABC1234'],
    ['abc-1234', 'ABC1234'],
    [' abc1d23 ', 'ABC1D23'],
  ])('normaliza e aceita %s', (input, expected) => {
    expect(plateSchema.parse(input)).toBe(expected);
  });

  it.each(['AB12345', 'ABCD123', '1234ABC', 'ABC12', ''])('rejeita %s', (input) => {
    const result = plateSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

describe('vehicleInputSchema', () => {
  const valid = {
    plate: 'abc-1d23',
    make: 'Fiat',
    model: 'Argo',
    year: 2022,
    color: 'Preto',
    category: 'HATCH',
  };

  it('aceita um veículo válido', () => {
    expect(vehicleInputSchema.parse(valid).plate).toBe('ABC1D23');
  });

  it('rejeita campos extras (.strict)', () => {
    expect(vehicleInputSchema.safeParse({ ...valid, extra: 1 }).success).toBe(false);
  });
});
