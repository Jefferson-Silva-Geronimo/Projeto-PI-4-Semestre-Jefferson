import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { toErrorBody } from '../src/middlewares/error.js';
import { AppError } from '../src/shared/errors/AppError.js';

describe('toErrorBody', () => {
  it('preserva AppError', () => {
    const body = toErrorBody(new AppError('Sem estoque.', 409, 'INSUFFICIENT_STOCK', { id: 1 }));
    expect(body).toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK', details: { id: 1 } });
  });

  it('traduz ZodError para 400', () => {
    const result = z.object({ nome: z.string() }).safeParse({});
    if (result.success) throw new Error('esperava falha');
    const body = toErrorBody(result.error);
    expect(body.status).toBe(400);
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['P2002', 409, 'CONFLICT'],
    ['P2025', 404, 'NOT_FOUND'],
    ['P2034', 409, 'CONCURRENT_UPDATE'],
    ['23P01', 409, 'SLOT_UNAVAILABLE'],
  ])('traduz %s', (code, status, mapped) => {
    expect(toErrorBody({ code })).toMatchObject({ status, code: mapped });
  });

  it('erro desconhecido vira 500 sem vazar mensagem', () => {
    const body = toErrorBody(new Error('segredo interno'));
    expect(body.status).toBe(500);
    expect(body.message).not.toContain('segredo');
  });
});
