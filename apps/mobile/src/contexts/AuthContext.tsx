import type { AuthSession, AuthUser, LoginInput, RegisterInput } from '@autocenter/contracts';
import { useQueryClient } from '@tanstack/react-query';
import type { AxiosInstance } from 'axios';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { API_URL } from '../config/env';
import { createApiClient } from '../services/api';
import { authStorage, type AuthStorage } from '../storage/authStorage';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  api: AxiosInstance;
  signIn: (input: LoginInput) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
  /** Atualiza o usuário em memória e no armazenamento (ex.: após editar o perfil). */
  updateUser: (user: AuthUser) => Promise<void>;
  /** Substitui os tokens (ex.: após trocar a senha, que encerra as outras sessões). */
  replaceSession: (session: AuthSession) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
  /** Injeção para testes. */
  storage?: AuthStorage;
  api?: AxiosInstance;
}

export function AuthProvider({
  children,
  storage = authStorage,
  api: injectedApi,
}: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const expireRef = useRef<() => void>(() => undefined);

  const api = useMemo(
    () =>
      injectedApi ??
      createApiClient({
        baseURL: API_URL,
        storage,
        onSessionExpired: () => expireRef.current(),
      }),
    [injectedApi, storage],
  );

  const endSession = useCallback(() => {
    setUser(null);
    setStatus('signedOut');
    queryClient.clear();
  }, [queryClient]);
  expireRef.current = endSession;

  // Restaura a sessão salva; o perfil é revalidado em segundo plano (offline mantém o cache).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await storage.load();
      if (cancelled) return;
      if (!stored) {
        setStatus('signedOut');
        return;
      }
      setUser(stored.user);
      setStatus('signedIn');
      try {
        const response = await api.get<{ user?: AuthUser }>('/v1/auth/me');
        // Resposta sem usuário não deve apagar a sessão em memória.
        if (cancelled || !response.data.user) return;
        setUser(response.data.user);
        await storage.save({ ...stored, ...(await storage.load()), user: response.data.user });
      } catch {
        // Sem rede: segue com o usuário em cache. Sessão inválida: o cliente HTTP encerra.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, storage]);

  const open = useCallback(
    async (session: AuthSession) => {
      await storage.save(session);
      setUser(session.user);
      setStatus('signedIn');
    },
    [storage],
  );

  const signIn = useCallback(
    async (input: LoginInput) => {
      const response = await api.post<AuthSession>('/v1/auth/login', input);
      await open(response.data);
    },
    [api, open],
  );

  const signUp = useCallback(
    async (input: RegisterInput) => {
      const response = await api.post<AuthSession>('/v1/auth/register', input);
      await open(response.data);
    },
    [api, open],
  );

  const signOut = useCallback(async () => {
    const stored = await storage.load();
    if (stored) {
      // Melhor esforço: o token é revogado no servidor, mas sair não depende da rede.
      api.post('/v1/auth/logout', { refreshToken: stored.refreshToken }).catch(() => undefined);
    }
    await storage.clear();
    endSession();
  }, [api, endSession, storage]);

  const updateUser = useCallback(
    async (next: AuthUser) => {
      const stored = await storage.load();
      if (stored) await storage.save({ ...stored, user: next });
      setUser(next);
    },
    [storage],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, api, signIn, signUp, signOut, updateUser, replaceSession: open }),
    [status, user, api, signIn, signUp, signOut, updateUser, open],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return context;
}

export function useApi(): AxiosInstance {
  return useAuth().api;
}
