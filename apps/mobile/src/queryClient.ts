import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';

const DAY = 24 * 60 * 60 * 1000;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: DAY,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

/** Cache persistido: lista de catálogo, veículos e OS ativas ficam legíveis offline (RNF-07). */
export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'autocenter.query-cache',
  throttleTime: 1_000,
});
