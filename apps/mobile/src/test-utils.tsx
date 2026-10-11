import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { AuthUser } from '@autocenter/contracts';
import { AuthProvider } from './contexts/AuthContext';
import { createApiClient } from './services/api';
import { createMemoryStorage } from './storage/authStorage';
import { ThemeProvider } from './theme/ThemeContext';

export interface FakeRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
}

export type FakeHandler = (request: FakeRequest) => { status?: number; data?: unknown };

/** Rotas no formato "GET /v1/vehicles". Sem rota → 404. */
export type FakeRoutes = Record<string, FakeHandler | { status?: number; data?: unknown }>;

export const clientUser: AuthUser = {
  id: 'u1',
  name: 'Maria Silva',
  email: 'maria@example.com',
  phone: '11912345678',
  role: 'CLIENTE',
  isGuest: false,
};

export function renderWithApp(
  ui: ReactElement,
  options: { routes?: FakeRoutes; user?: AuthUser } = {},
) {
  const calls: FakeRequest[] = [];
  const routes = options.routes ?? {};

  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const [pathname = '', search = ''] = (config.url ?? '').split('?');
    const query = Object.fromEntries(new URLSearchParams(search));
    const request: FakeRequest = {
      method: (config.method ?? 'get').toUpperCase(),
      path: pathname,
      query,
      body: config.data ? JSON.parse(config.data as string) : undefined,
    };
    calls.push(request);

    const route = routes[`${request.method} ${request.path}`];
    const result =
      typeof route === 'function'
        ? route(request)
        : (route ?? { status: 404, data: { error: { code: 'NOT_FOUND' } } });
    const status = result.status ?? 200;
    const response = { data: result.data ?? {}, status, statusText: '', headers: {}, config };
    if (status >= 400) throw new AxiosError('falha', 'ERR_BAD_REQUEST', config, null, response);
    return response;
  };

  const storage = createMemoryStorage({
    accessToken: 'access',
    refreshToken: 'r'.repeat(30),
    user: options.user ?? clientUser,
  });
  const api = createApiClient({
    baseURL: 'http://api.test',
    storage,
    adapter,
    onSessionExpired: () => undefined,
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });

  const utils = render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 800 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider api={api} storage={storage}>
            {ui}
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { ...utils, calls, storage };
}

/** `navigation` mínimo para telas que recebem props de React Navigation. */
export function fakeNavigation() {
  return {
    navigate: jest.fn(),
    replace: jest.fn(),
    goBack: jest.fn(),
    popToTop: jest.fn(),
    push: jest.fn(),
  };
}
