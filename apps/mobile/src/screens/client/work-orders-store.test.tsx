import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { fakeNavigation, renderWithApp } from '../../test-utils';
import { CartScreen } from './CartScreen';
import { WorkOrderDetailScreen } from './WorkOrderDetailScreen';

jest.setTimeout(30_000);
const SLOW = { timeout: 10_000 };

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));

const workOrder = {
  id: 'wo1',
  number: 12,
  status: 'AWAITING_APPROVAL',
  odometerKm: 30000,
  subtotalInCents: 12000,
  discountInCents: 0,
  totalInCents: 12000,
  paidInCents: 0,
  balanceInCents: 12000,
  startedAt: '2030-06-03T13:00:00Z',
  readyAt: null,
  deliveredAt: null,
  warrantyUntil: null,
  createdAt: '2030-06-03T12:00:00Z',
  vehicle: { id: 'v1', plate: 'ABC1D23', make: 'Fiat', model: 'Argo', color: 'Preto' },
  photos: [
    {
      id: 'p1',
      stage: 'CHECK_IN',
      url: 'https://exemplo.com/a.jpg',
      caption: 'Risco leve no para-choque',
    },
  ],
  items: [
    {
      id: 'i1',
      kind: 'SERVICE',
      description: 'Troca de óleo e filtro',
      quantity: 1,
      unitPriceInCents: 12000,
      subtotalInCents: 12000,
      approvalStatus: 'NOT_REQUIRED',
      approvalChannel: null,
      reason: null,
      warrantyDays: 90,
    },
    {
      id: 'i2',
      kind: 'PART',
      description: 'Pastilha de freio',
      quantity: 2,
      unitPriceInCents: 9000,
      subtotalInCents: 18000,
      approvalStatus: 'PENDING',
      approvalChannel: null,
      reason: null,
      warrantyDays: null,
    },
  ],
};

describe('detalhe da OS', () => {
  it('mostra o item pendente fora do total e aprova após confirmação', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.text === 'Aprovar')?.onPress?.();
    });
    const { calls } = renderWithApp(
      <WorkOrderDetailScreen
        navigation={fakeNavigation() as never}
        route={{ key: 'k', name: 'WorkOrderDetail', params: { id: 'wo1' } } as never}
      />,
      {
        routes: {
          'GET /v1/work-orders/wo1': { data: workOrder },
          'POST /v1/work-orders/wo1/items/i2/approval': {
            data: { ...workOrder, status: 'IN_PROGRESS' },
          },
        },
      },
    );

    expect(await screen.findByText('Ordem de serviço 12', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Aprovação pendente')).toBeTruthy();
    expect(screen.getByText('Aguardando aprovação (não somado)')).toBeTruthy();
    // Foto com legenda como nome acessível.
    expect(screen.getByLabelText('Entrada: Risco leve no para-choque')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Aprovar' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path === '/v1/work-orders/wo1/items/i2/approval')?.body).toEqual({
        decision: 'APPROVE',
      }),
    );
    expect(await screen.findByText('Sua decisão foi registrada.', {}, SLOW)).toBeTruthy();
    expect(alert).toHaveBeenCalled();
    alert.mockRestore();
  });
});

describe('carrinho', () => {
  const item = {
    id: 'c1',
    productId: 'p1',
    name: 'Óleo 5W30 1L',
    imageUrl: null,
    unitPriceInCents: 4500,
    quantity: 2,
    subtotalInCents: 9000,
    available: 10,
    purchasable: true,
  };

  it('mostra o total, avisa a reserva e inicia o pagamento', async () => {
    const navigation = fakeNavigation();
    const { calls } = renderWithApp(
      <CartScreen navigation={navigation as never} route={{} as never} />,
      {
        routes: {
          'GET /v1/cart': { data: { items: [item], itemCount: 2, totalInCents: 9000 } },
          'POST /v1/payments/checkout': {
            status: 201,
            data: {
              orderId: 'o1',
              initPoint: 'https://pagamento.exemplo/o1',
              expiresAt: '2030-06-03T14:30:00Z',
              totalInCents: 9000,
            },
          },
        },
      },
    );

    expect(await screen.findByText('Óleo 5W30 1L', {}, SLOW)).toBeTruthy();
    expect(screen.getByText(/Total: R\$\s90,00/)).toBeTruthy();
    expect(screen.getByText(/reservamos os itens por 30 minutos/)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Pagar com Mercado Pago' }));
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('OrderDetail', { id: 'o1' }),
    );
    expect(calls.some((c) => c.method === 'POST' && c.path === '/v1/payments/checkout')).toBe(true);
  });

  it('bloqueia o pagamento quando um item não tem estoque suficiente', async () => {
    renderWithApp(<CartScreen navigation={fakeNavigation() as never} route={{} as never} />, {
      routes: {
        'GET /v1/cart': {
          data: {
            items: [{ ...item, purchasable: false }],
            itemCount: 2,
            totalInCents: 9000,
          },
        },
      },
    });
    expect(await screen.findByText(/Sem estoque suficiente/, {}, SLOW)).toBeTruthy();
    const pay = screen.getByRole('button', { name: 'Pagar com Mercado Pago' });
    expect(pay.props.accessibilityState.disabled).toBe(true);
  });

  it('carrinho vazio mostra estado vazio em texto', async () => {
    renderWithApp(<CartScreen navigation={fakeNavigation() as never} route={{} as never} />, {
      routes: { 'GET /v1/cart': { data: { items: [], itemCount: 0, totalInCents: 0 } } },
    });
    expect(await screen.findByText('Seu carrinho está vazio', {}, SLOW)).toBeTruthy();
  });
});
