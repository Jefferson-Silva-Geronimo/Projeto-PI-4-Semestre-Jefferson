import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../../contexts/AuthContext';
import { RootNavigator } from '../../navigation/RootNavigator';
import { createApiClient } from '../../services/api';
import { createMemoryStorage } from '../../storage/authStorage';
import { ThemeProvider } from '../../theme/ThemeContext';

const user = {
  id: 'u1',
  name: 'Maria Silva',
  email: 'maria@example.com',
  phone: '11912345678',
  role: 'CLIENTE' as const,
  isGuest: false,
};

type Handler = (config: InternalAxiosRequestConfig) => { status: number; data: unknown };

function setup(handler: Handler) {
  const requests: { url: string; body: unknown }[] = [];
  const adapter: AxiosAdapter = async (config) => {
    requests.push({
      url: config.url ?? '',
      body: config.data ? JSON.parse(config.data as string) : undefined,
    });
    const { status, data } = handler(config);
    const response = { data, status, statusText: '', headers: {}, config };
    if (status >= 400) {
      throw new AxiosError('falha', 'ERR_BAD_REQUEST', config, null, response);
    }
    return response;
  };

  const storage = createMemoryStorage();
  const api = createApiClient({
    baseURL: 'http://api.test',
    storage,
    adapter,
    onSessionExpired: () => undefined,
  });

  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 800 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider>
        <QueryClientProvider client={new QueryClient()}>
          <AuthProvider api={api} storage={storage}>
            <NavigationContainer>
              <RootNavigator />
            </NavigationContainer>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { requests, storage };
}

// A primeira renderização da navegação é lenta no Jest; evita timeouts de 1 s.
jest.setTimeout(30_000);
const SLOW = { timeout: 10_000 };

describe('fluxo de acesso', () => {
  it('mostra os campos obrigatórios em texto antes de chamar a API', async () => {
    const { requests } = setup(() => ({ status: 200, data: {} }));
    await screen.findByText('Esqueci minha senha', {}, SLOW);

    fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe o e-mail.')).toBeTruthy();
    expect(screen.getByText('Informe a senha.')).toBeTruthy();
    expect(requests.filter((r) => r.url.includes('login'))).toHaveLength(0);
  });

  it('entra com credenciais válidas e guarda a sessão', async () => {
    const { requests, storage } = setup((config) => {
      if (config.url?.endsWith('/v1/auth/login')) {
        return {
          status: 200,
          data: { accessToken: 'a', refreshToken: 'r'.repeat(30), user },
        };
      }
      return { status: 200, data: { user } };
    });
    await screen.findByText('Esqueci minha senha', {}, SLOW);

    fireEvent.changeText(screen.getByLabelText('E-mail'), 'MARIA@example.com');
    fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-segura-123');
    fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));

    // O cliente entra na Home do app (saudação com o primeiro nome).
    expect(await screen.findByText('Olá, Maria', {}, SLOW)).toBeTruthy();
    const login = requests.find((r) => r.url.endsWith('/v1/auth/login'));
    expect(login?.body).toEqual({ email: 'maria@example.com', password: 'senha-segura-123' });
    expect((await storage.load())?.user.id).toBe('u1');
  });

  it('exibe a mensagem em português para credenciais inválidas', async () => {
    setup(() => ({
      status: 401,
      data: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid' } },
    }));
    await screen.findByText('Esqueci minha senha', {}, SLOW);

    fireEvent.changeText(screen.getByLabelText('E-mail'), 'maria@example.com');
    fireEvent.changeText(screen.getByLabelText('Senha'), 'errada-123456');
    fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));

    const alert = await screen.findByText('E-mail ou senha incorretos.');
    expect(alert.props.accessibilityRole).toBe('alert');
  });

  it('cadastro exige aceite dos termos e senha com 8+ caracteres', async () => {
    setup(() => ({ status: 200, data: {} }));
    await screen.findByText('Criar conta', {}, SLOW);
    fireEvent.press(screen.getByRole('link', { name: 'Criar conta' }));

    await screen.findByText('Nome completo', {}, SLOW);
    fireEvent.changeText(screen.getByLabelText('Nome completo'), 'Maria Silva');
    fireEvent.changeText(screen.getByLabelText('E-mail'), 'maria@example.com');
    fireEvent.changeText(screen.getByLabelText('Telefone com DDD'), '11 91234-5678');
    fireEvent.changeText(screen.getByLabelText('Senha'), 'curta');
    fireEvent.press(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => expect(screen.getByText(/ao menos 8 caracteres/i)).toBeTruthy());
    expect(screen.getByText(/aceitar os termos/i)).toBeTruthy();
  });

  it('recuperação com token direto leva à criação da nova senha', async () => {
    setup((config) =>
      config.url?.endsWith('/v1/auth/forgot-password')
        ? { status: 200, data: { message: 'ok', resetToken: 'tok-123' } }
        : { status: 200, data: {} },
    );
    await screen.findByText('Esqueci minha senha', {}, SLOW);
    fireEvent.press(screen.getByRole('link', { name: 'Esqueci minha senha' }));
    await screen.findByText('Continuar', {}, SLOW);
    fireEvent.changeText(screen.getByLabelText('E-mail'), 'maria@example.com');
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('Criar nova senha', {}, SLOW)).toBeTruthy();
    expect(screen.queryByLabelText('Código do e-mail')).toBeNull();
  });

  it('recuperação de senha mostra confirmação genérica', async () => {
    setup((config) =>
      config.url?.endsWith('/v1/auth/forgot-password')
        ? { status: 200, data: { message: 'ok' } }
        : { status: 200, data: {} },
    );
    await screen.findByText('Esqueci minha senha', {}, SLOW);
    fireEvent.press(screen.getByRole('link', { name: 'Esqueci minha senha' }));

    await screen.findByText('Continuar', {}, SLOW);
    fireEvent.changeText(screen.getByLabelText('E-mail'), 'qualquer@example.com');
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText(/Se o e-mail estiver cadastrado/)).toBeTruthy();
  });
});
