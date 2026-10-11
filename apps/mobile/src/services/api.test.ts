import type { AuthUser } from '@autocenter/contracts';
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryStorage } from '../storage/authStorage';
import { createApiClient } from './api';
import { toApiError } from './errors';

const user: AuthUser = {
  id: 'u1',
  name: 'Maria',
  email: 'maria@example.com',
  phone: null,
  role: 'CLIENTE',
  isGuest: false,
};

function respond(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  return { data, status, statusText: '', headers: {}, config };
}

function reject(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  return new AxiosError('falha', 'ERR_BAD_REQUEST', config, null, respond(config, status, data));
}

function setup(options: { refreshStatus?: number; networkOnRefresh?: boolean } = {}) {
  const calls: string[] = [];
  const state = { refreshCalls: 0, validToken: 'access-new' };

  const adapter: AxiosAdapter = async (config) => {
    const url = config.url ?? '';
    calls.push(url);

    if (url.endsWith('/v1/auth/refresh')) {
      state.refreshCalls += 1;
      if (options.networkOnRefresh) throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      if (options.refreshStatus && options.refreshStatus >= 400) {
        throw reject(config, options.refreshStatus, { error: { code: 'INVALID_REFRESH_TOKEN' } });
      }
      return respond(config, 200, { accessToken: 'access-new', refreshToken: 'refresh-new', user });
    }
    if (url.endsWith('/v1/auth/login')) {
      throw reject(config, 401, { error: { code: 'INVALID_CREDENTIALS' } });
    }
    const auth = String(config.headers.get('Authorization') ?? '');
    if (auth === `Bearer ${state.validToken}`) return respond(config, 200, { ok: true });
    throw reject(config, 401, { error: { code: 'TOKEN_EXPIRED' } });
  };

  const storage = createMemoryStorage({
    accessToken: 'access-old',
    refreshToken: 'refresh-old',
    user,
  });
  let expired = 0;
  const client = createApiClient({
    baseURL: 'http://api.test',
    storage,
    adapter,
    onSessionExpired: () => {
      expired += 1;
    },
  });
  return { client, storage, calls, state, expiredCount: () => expired };
}

describe('createApiClient', () => {
  it('renova uma única vez para várias requisições simultâneas e refaz todas', async () => {
    const { client, storage, state } = setup();
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) => client.get(`/v1/vehicles?i=${i}`)),
    );
    expect(results.every((r) => r.data.ok === true)).toBe(true);
    expect(state.refreshCalls).toBe(1);
    expect((await storage.load())?.refreshToken).toBe('refresh-new');
  });

  it('encerra a sessão quando o refresh é recusado', async () => {
    const { client, storage, expiredCount } = setup({ refreshStatus: 401 });
    await expect(client.get('/v1/vehicles')).rejects.toBeTruthy();
    expect(await storage.load()).toBeNull();
    expect(expiredCount()).toBe(1);
  });

  it('mantém a sessão quando a renovação falha por rede', async () => {
    const { client, storage, expiredCount } = setup({ networkOnRefresh: true });
    await expect(client.get('/v1/vehicles')).rejects.toBeTruthy();
    expect(await storage.load()).not.toBeNull();
    expect(expiredCount()).toBe(0);
  });

  it('não tenta renovar em credenciais inválidas de login', async () => {
    const { client, state } = setup();
    await expect(client.post('/v1/auth/login', {})).rejects.toBeTruthy();
    expect(state.refreshCalls).toBe(0);
  });
});

describe('toApiError', () => {
  it('escolhe a mensagem pelo código e trata ausência de resposta como rede', async () => {
    const response = reject({ url: '/x', headers: {} } as InternalAxiosRequestConfig, 401, {
      error: { code: 'INVALID_CREDENTIALS', message: 'texto do servidor' },
    });
    expect(toApiError(response)).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'E-mail ou senha incorretos.',
    });

    const network = new AxiosError('Network Error', 'ERR_NETWORK');
    expect(toApiError(network).code).toBe('NETWORK');
    expect(toApiError(new Error('x')).code).toBe('UNKNOWN');
  });
});
