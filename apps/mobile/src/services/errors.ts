import axios from 'axios';
import { errorMessage } from '../i18n/pt-BR';

export interface AppApiError {
  /** Código estável da API (ou NETWORK / UNKNOWN). */
  code: string;
  /** Mensagem em pt-BR escolhida pelo código, nunca pelo texto do servidor. */
  message: string;
  status?: number;
  details?: unknown;
}

function isAppApiError(error: unknown): error is AppApiError {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as AppApiError).code === 'string' &&
    typeof (error as AppApiError).message === 'string' &&
    !axios.isAxiosError(error) &&
    !(error instanceof Error)
  );
}

/** Idempotente: erros já traduzidos (vindos de mutações) passam sem alteração. */
export function toApiError(error: unknown): AppApiError {
  if (isAppApiError(error)) return error;
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return { code: 'NETWORK', message: errorMessage('NETWORK') };
    }
    const body = error.response.data as
      { error?: { code?: string; message?: string; details?: unknown } } | undefined;
    const code = body?.error?.code ?? 'UNKNOWN';
    return {
      code,
      message: errorMessage(code),
      status: error.response.status,
      details: body?.error?.details,
    };
  }
  return { code: 'UNKNOWN', message: errorMessage('UNKNOWN') };
}

/** Erros de validação por campo (`details` do VALIDATION_ERROR). */
export function fieldErrors(error: AppApiError): Record<string, string> {
  if (error.code !== 'VALIDATION_ERROR' || !Array.isArray(error.details)) return {};
  const result: Record<string, string> = {};
  for (const item of error.details as { path?: string; message?: string }[]) {
    if (item.path && item.message && !(item.path in result)) result[item.path] = item.message;
  }
  return result;
}
