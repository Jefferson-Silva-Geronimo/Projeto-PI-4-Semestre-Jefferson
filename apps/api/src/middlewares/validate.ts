import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

type Target = 'body' | 'params' | 'query';

/** Valida e substitui `req[target]` pelo valor já tipado/normalizado (Zod `.strict()`). */
export function validate(schema: ZodType, target: Target = 'body'): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      next(result.error);
      return;
    }
    // `req.query` é somente leitura no Express 5.
    Object.defineProperty(req, target, {
      value: result.data,
      writable: true,
      configurable: true,
      enumerable: true,
    });
    next();
  };
}

/** Lê o valor já validado pelo middleware `validate` com o tipo inferido do schema. */
export function validated<T>(value: unknown): T {
  return value as T;
}
