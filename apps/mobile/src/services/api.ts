import type { AuthSession } from '@autocenter/contracts';
import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { AuthStorage } from '../storage/authStorage';

export interface ApiClientOptions {
  baseURL: string;
  storage: AuthStorage;
  /** Chamado quando a renovação falha de vez (sessão encerrada). */
  onSessionExpired: () => void;
  /** Permite injetar um adapter nos testes. */
  adapter?: AxiosRequestConfig['adapter'];
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

const AUTH_PATHS = ['/v1/auth/login', '/v1/auth/register', '/v1/auth/refresh'];

function errorCodeOf(error: AxiosError): string | undefined {
  return (error.response?.data as { error?: { code?: string } } | undefined)?.error?.code;
}

/**
 * Cliente HTTP com Bearer e renovação automática: várias requisições que recebem 401 ao mesmo
 * tempo esperam uma única chamada de refresh (fila única).
 */
export function createApiClient(options: ApiClientOptions): AxiosInstance {
  const { storage, onSessionExpired } = options;
  const client = axios.create({
    baseURL: options.baseURL,
    timeout: 15_000,
    adapter: options.adapter,
  });

  let refreshing: Promise<string | null> | null = null;

  async function refreshAccessToken(): Promise<string | null> {
    const session = await storage.load();
    if (!session) return null;
    try {
      const response = await axios.post<AuthSession>(
        `${options.baseURL}/v1/auth/refresh`,
        { refreshToken: session.refreshToken },
        { timeout: 15_000, adapter: options.adapter },
      );
      await storage.save(response.data);
      return response.data.accessToken;
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      // Falha de rede não encerra a sessão; recusa do servidor encerra.
      if (status === 401 || status === 400) {
        await storage.clear();
        onSessionExpired();
      }
      return null;
    }
  }

  client.interceptors.request.use(async (config) => {
    const session = await storage.load();
    if (session && !config.headers.has('Authorization')) {
      config.headers.set('Authorization', `Bearer ${session.accessToken}`);
    }
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const config = error.config as RetriableConfig | undefined;
      const url = config?.url ?? '';
      const isAuthCall = AUTH_PATHS.some((path) => url.endsWith(path));
      const code = errorCodeOf(error);
      const expired = error.response?.status === 401 && (code === 'TOKEN_EXPIRED' || !code);

      if (!config || !expired || isAuthCall || config._retried) throw error;
      config._retried = true;

      refreshing ??= refreshAccessToken().finally(() => {
        refreshing = null;
      });
      const token = await refreshing;
      if (!token) throw error;

      config.headers.set('Authorization', `Bearer ${token}`);
      return client.request(config);
    },
  );

  return client;
}
