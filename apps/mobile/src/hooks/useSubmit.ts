import { useCallback, useRef, useState } from 'react';
import { fieldErrors, toApiError, type AppApiError } from '../services/errors';

export interface SubmitState {
  loading: boolean;
  /** Erro geral do envio (rede, credenciais...). */
  error: AppApiError | null;
  /** Erros por campo vindos da API (VALIDATION_ERROR). */
  serverFieldErrors: Record<string, string>;
}

/**
 * Executa uma ação assíncrona de formulário: controla carregamento, evita duplo envio e traduz
 * o erro pelo código da API.
 */
export function useSubmit() {
  const [state, setState] = useState<SubmitState>({
    loading: false,
    error: null,
    serverFieldErrors: {},
  });
  const running = useRef(false);

  const run = useCallback(async <T>(action: () => Promise<T>): Promise<T | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setState({ loading: true, error: null, serverFieldErrors: {} });
    try {
      const result = await action();
      setState({ loading: false, error: null, serverFieldErrors: {} });
      return result;
    } catch (caught) {
      const error = toApiError(caught);
      setState({ loading: false, error, serverFieldErrors: fieldErrors(error) });
      return undefined;
    } finally {
      running.current = false;
    }
  }, []);

  const reset = useCallback(
    () => setState({ loading: false, error: null, serverFieldErrors: {} }),
    [],
  );

  return { ...state, run, reset };
}
