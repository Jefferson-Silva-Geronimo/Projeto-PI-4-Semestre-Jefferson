import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';
import { AppError } from '../shared/errors/AppError.js';

interface ErrorBody {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

function readProp(error: unknown, key: string): unknown {
  return typeof error === 'object' && error !== null && key in error
    ? (error as Record<string, unknown>)[key]
    : undefined;
}

/** Traduz qualquer erro conhecido (AppError, Zod, Prisma, JSON inválido) para o envelope único. */
export function toErrorBody(error: unknown): ErrorBody {
  if (error instanceof AppError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof ZodError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Dados inválidos.',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  // Erros do body-parser
  const type = readProp(error, 'type');
  if (type === 'entity.parse.failed') {
    return { status: 400, code: 'INVALID_JSON', message: 'JSON inválido.' };
  }
  if (type === 'entity.too.large') {
    return {
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Corpo da requisição muito grande.',
    };
  }

  switch (readProp(error, 'code')) {
    case 'P2002':
      return { status: 409, code: 'CONFLICT', message: 'Registro já existe.' };
    case 'P2025':
      return { status: 404, code: 'NOT_FOUND', message: 'Registro não encontrado.' };
    case 'P2034':
      return {
        status: 409,
        code: 'CONCURRENT_UPDATE',
        message: 'Conflito de concorrência. Tente novamente.',
      };
    case '23P01': // exclusion_violation (restrição EXCLUDE de agendamento)
      return { status: 409, code: 'SLOT_UNAVAILABLE', message: 'Horário indisponível.' };
  }

  return { status: 500, code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' };
}

export function createNotFoundHandler(): RequestHandler {
  return (_req, _res, next) => {
    next(new AppError('Rota não encontrada.', 404, 'ROUTE_NOT_FOUND'));
  };
}

export function createErrorMiddleware(logger: Logger): ErrorRequestHandler {
  return (error, req, res, _next) => {
    const body = toErrorBody(error);
    if (body.status >= 500) {
      logger.error({ err: error, requestId: req.id, path: req.path }, 'Erro não tratado');
    }
    res.status(body.status).json({
      error: { code: body.code, message: body.message, details: body.details },
    });
  };
}
