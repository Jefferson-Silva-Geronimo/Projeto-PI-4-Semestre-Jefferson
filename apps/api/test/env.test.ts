import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

const base = {
  DATABASE_URL: 'postgresql://x',
  JWT_SECRET: 'a'.repeat(32),
};

describe('parseEnv', () => {
  it('aplica padrões', () => {
    const env = parseEnv({ ...base });
    expect(env.PORT).toBe(3333);
    expect(env.TRUST_PROXY).toBe(false);
  });

  it('rejeita JWT_SECRET curto', () => {
    expect(() => parseEnv({ ...base, JWT_SECRET: 'curto' })).toThrow(/JWT_SECRET/);
  });

  it('exige CORS explícito em produção', () => {
    expect(() => parseEnv({ ...base, NODE_ENV: 'production' })).toThrow(/CORS_ORIGINS/);
    expect(() => parseEnv({ ...base, NODE_ENV: 'production', CORS_ORIGINS: '*' })).toThrow(
      /CORS_ORIGINS/,
    );
    expect(
      parseEnv({ ...base, NODE_ENV: 'production', CORS_ORIGINS: 'https://app.exemplo.com' })
        .CORS_ORIGINS,
    ).toEqual(['https://app.exemplo.com']);
  });
});
