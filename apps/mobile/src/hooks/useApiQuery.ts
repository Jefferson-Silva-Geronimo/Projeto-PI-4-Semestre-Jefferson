import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type { AxiosInstance } from 'axios';
import { useApi } from '../contexts/AuthContext';
import { toApiError, type AppApiError } from '../services/errors';

/** GET tipado com erro já traduzido (código + mensagem pt-BR). */
export function useApiQuery<T>(
  key: QueryKey,
  fetcher: (api: AxiosInstance) => Promise<T>,
  options: { enabled?: boolean; refetchInterval?: number | false; staleTime?: number } = {},
) {
  const api = useApi();
  const query = useQuery<T, AppApiError>({
    queryKey: key,
    queryFn: async () => {
      try {
        return await fetcher(api);
      } catch (error) {
        throw toApiError(error);
      }
    },
    ...options,
  });
  return query;
}

/** Mutação com invalidação por prefixo de chave e erro traduzido. */
export function useApiMutation<TInput, TOutput>(
  mutator: (api: AxiosInstance, input: TInput) => Promise<TOutput>,
  options: {
    invalidate?: QueryKey[];
  } & Omit<UseMutationOptions<TOutput, AppApiError, TInput>, 'mutationFn'> = {},
) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { invalidate = [], onSuccess, ...rest } = options;

  return useMutation<TOutput, AppApiError, TInput>({
    ...rest,
    mutationFn: async (input) => {
      try {
        return await mutator(api, input);
      } catch (error) {
        throw toApiError(error);
      }
    },
    onSuccess: async (data, variables, onMutateResult, context) => {
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      await onSuccess?.(data, variables, onMutateResult, context);
    },
  });
}
