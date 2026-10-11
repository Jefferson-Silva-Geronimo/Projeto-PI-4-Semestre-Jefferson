import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ptBR } from '../../i18n/pt-BR';
import { RootNavigator } from '../../navigation/RootNavigator';
import { fakeNavigation, renderWithApp, type FakeRoutes } from '../../test-utils';
import { PaymentScreen } from './PaymentScreen';
import { StaffWorkOrderScreen } from './StaffWorkOrderScreen';

jest.setTimeout(30_000);
const SLOW = { timeout: 10_000 };

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));

const dashboard = {
  workOrdersByStatus: { OPEN: 1, AWAITING_APPROVAL: 0, IN_PROGRESS: 2, READY: 0 },
  vehiclesInYard: 3,
  pendingApprovals: { count: 2, oldestRequestedAt: '2030-06-03T12:00:00Z' },
};

const baseOrder = {
  id: 'wo1',
  number: 7,
  status: 'READY',
  odometerKm: 1000,
  subtotalInCents: 12000,
  discountInCents: 0,
  totalInCents: 12000,
  paidInCents: 2000,
  balanceInCents: 10000,
  startedAt: null,
  readyAt: null,
  deliveredAt: null,
  warrantyUntil: null,
  createdAt: '2030-06-03T12:00:00Z',
  vehicle: { id: 'v1', plate: 'ABC1D23', make: 'Fiat', model: 'Argo', color: 'Preto' },
  customer: { id: 'c1', name: 'Maria Silva', phone: '11999990000' },
  technician: null,
  bay: null,
  appointment: null,
  fuelLevel: 50,
  belongings: null,
  checkInNotes: null,
  damages: [],
  balanceDueReason: null,
  photos: [],
  payments: [],
  items: [
    {
      id: 'i1',
      kind: 'SERVICE',
      description: 'Troca de óleo',
      quantity: 1,
      unitPriceInCents: 12000,
      subtotalInCents: 12000,
      approvalStatus: 'NOT_REQUIRED',
      approvalChannel: null,
      reason: null,
      warrantyDays: 90,
    },
  ],
};

const staff = (role: 'ADMIN' | 'ATENDENTE' | 'TECNICO') => ({
  id: 'staff1',
  name: 'Equipe Teste',
  email: 'equipe@example.com',
  phone: null,
  role,
  isGuest: false,
});

describe('navegação por papel', () => {
  const routes: FakeRoutes = {
    'GET /v1/auth/me': { data: {} },
    'GET /v1/staff/dashboard': { data: dashboard },
    'GET /v1/staff/work-orders': { data: { data: [], pagination: {} } },
  };

  it('administrador vê Catálogo e o painel com indicadores em texto', async () => {
    renderWithApp(
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>,
      { routes, user: staff('ADMIN') },
    );
    expect(await screen.findByText('Painel · Equipe', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Catálogo')).toBeTruthy();
    expect(screen.queryByText('Fila')).toBeNull();
    expect(await screen.findByLabelText(/^Aprovações pendentes: 2/, {}, SLOW)).toBeTruthy();
  });

  it('atendente vê Fila e não vê Catálogo', async () => {
    renderWithApp(
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>,
      { routes, user: staff('ATENDENTE') },
    );
    expect(await screen.findByText('Fila', {}, SLOW)).toBeTruthy();
    expect(screen.queryByText('Catálogo')).toBeNull();
  });

  it('técnico vê só Minhas tarefas e Perfil', async () => {
    renderWithApp(
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>,
      { routes, user: staff('TECNICO') },
    );
    // Aparece no título da tela e no rótulo da aba.
    expect((await screen.findAllByText('Minhas tarefas', {}, SLOW)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Agenda')).toBeNull();
    expect(screen.queryByText('Painel')).toBeNull();
  });
});

describe('ordem de serviço da equipe', () => {
  function renderOrder(role: 'ADMIN' | 'ATENDENTE' | 'TECNICO', routes: FakeRoutes = {}) {
    const navigation = fakeNavigation();
    const utils = renderWithApp(
      <StaffWorkOrderScreen
        navigation={navigation as never}
        route={{ key: 'k', name: 'StaffWorkOrder', params: { id: 'wo1' } } as never}
      />,
      {
        user: staff(role),
        routes: {
          'GET /v1/staff/work-orders/wo1': { data: baseOrder },
          'GET /v1/staff/technicians': { data: { data: [{ id: 't1', name: 'Técnico Um' }] } },
          ...routes,
        },
      },
    );
    return { navigation, ...utils };
  }

  it('atendente recebe pagamento e entrega; mostra erro em português quando falta quitar', async () => {
    const { calls } = renderOrder('ATENDENTE', {
      'PATCH /v1/staff/work-orders/wo1/status': {
        status: 409,
        data: { error: { code: 'PAYMENT_REQUIRED', message: 'x' } },
      },
    });

    expect(await screen.findByText('Ordem de serviço 7', {}, SLOW)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Receber pagamento' })).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Entregar veículo' }));
    expect(
      await screen.findByText('Receba o pagamento antes de entregar o veículo.', {}, SLOW),
    ).toBeTruthy();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ action: 'deliver' });
  });

  it('só o administrador vê a entrega com saldo devedor', async () => {
    renderOrder('ATENDENTE');
    await screen.findByText('Ordem de serviço 7', {}, SLOW);
    expect(screen.queryByRole('button', { name: 'Entregar com saldo devedor' })).toBeNull();
  });

  it('técnico não vê pagamento, entrega nem cancelamento', async () => {
    renderOrder('TECNICO');
    await screen.findByText('Ordem de serviço 7', {}, SLOW);
    expect(screen.queryByRole('button', { name: 'Receber pagamento' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Entregar veículo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancelar ordem de serviço' })).toBeNull();
  });
});

describe('pagamento no balcão', () => {
  it('calcula o troco em dinheiro e envia valor e recebido', async () => {
    const navigation = fakeNavigation();
    const { calls } = renderWithApp(
      <PaymentScreen
        navigation={navigation as never}
        route={{ key: 'k', name: 'Payment', params: { workOrderId: 'wo1' } } as never}
      />,
      {
        user: staff('ATENDENTE'),
        routes: {
          'GET /v1/staff/work-orders/wo1': { data: baseOrder },
          'POST /v1/staff/work-orders/wo1/payments': { status: 201, data: baseOrder },
        },
      },
    );

    expect(await screen.findByText(/Saldo a pagar: R\$\s100,00/, {}, SLOW)).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Dinheiro' }));
    fireEvent.changeText(screen.getByLabelText('Valor entregue pelo cliente'), '150,00');
    expect(await screen.findByText(/Troco: R\$\s50,00/)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Confirmar recebimento' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      method: 'CASH',
      amountInCents: 10000,
      receivedInCents: 15000,
    });
  });

  it('bloqueia valor acima do saldo antes de chamar a API', async () => {
    const { calls } = renderWithApp(
      <PaymentScreen
        navigation={fakeNavigation() as never}
        route={{ key: 'k', name: 'Payment', params: { workOrderId: 'wo1' } } as never}
      />,
      {
        user: staff('ATENDENTE'),
        routes: { 'GET /v1/staff/work-orders/wo1': { data: baseOrder } },
      },
    );
    await screen.findByText(/Saldo a pagar/, {}, SLOW);
    fireEvent.changeText(
      screen.getByLabelText('Valor a receber (em branco = saldo total)'),
      '500,00',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Confirmar recebimento' }));
    expect(await screen.findByText(/O valor é maior que o saldo/)).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
});

describe('mensagens de erro', () => {
  /** Coleta os códigos `new AppError(..., status, 'CODE')` emitidos pela API. */
  function apiErrorCodes(): Set<string> {
    const root = join(__dirname, '../../../../api/src');
    const codes = new Set<string>();
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith('.ts')) {
          const source = readFileSync(path, 'utf8');
          for (const match of source.matchAll(/new AppError\([\s\S]*?,\s*\d{3},\s*'([A-Z_]+)'/g)) {
            codes.add(match[1]!);
          }
        }
      }
    };
    walk(root);
    return codes;
  }

  it('todo código de erro da API tem mensagem em pt-BR', () => {
    const missing = [...apiErrorCodes()].filter((code) => !(code in ptBR.errors));
    expect(missing).toEqual([]);
  });
});
