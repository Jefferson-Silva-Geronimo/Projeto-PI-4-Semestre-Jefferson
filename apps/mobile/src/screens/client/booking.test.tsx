import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { fakeNavigation, renderWithApp, type FakeRoutes } from '../../test-utils';
import { BookingScreen } from './BookingScreen';

jest.setTimeout(30_000);

const vehicle = {
  id: 'v1',
  plate: 'ABC1D23',
  make: 'Fiat',
  model: 'Argo',
  year: 2022,
  color: 'Preto',
  category: 'HATCH',
  fuel: null,
  odometerKm: null,
  notes: null,
};

const wash = {
  id: 's1',
  name: 'Lavagem simples',
  description: 'Lavagem externa',
  includes: [],
  category: 'LAVAGEM',
  bayType: 'WASH',
  warrantyDays: 0,
  imageUrl: null,
  price: { priceInCents: 4000, durationMinutes: 30 },
  priceFromInCents: 3000,
};
const oil = {
  ...wash,
  id: 's2',
  name: 'Troca de óleo',
  category: 'MECANICA',
  bayType: 'LIFT',
  price: { priceInCents: 12000, durationMinutes: 60 },
};

const SLOT_A = '2030-06-03T12:00:00Z'; // 09:00 local
const SLOT_B = '2030-06-03T12:30:00Z'; // 09:30 local

function routes(overrides: FakeRoutes = {}): FakeRoutes {
  return {
    'GET /v1/vehicles': { data: { data: [vehicle] } },
    'GET /v1/services': { data: { data: [wash, oil], pagination: {} } },
    'GET /v1/availability': {
      data: {
        date: '2030-06-03',
        durationMinutes: 30,
        totalInCents: 4000,
        slots: [SLOT_A, SLOT_B],
      },
    },
    ...overrides,
  };
}

function setup(overrides: FakeRoutes = {}) {
  const navigation = fakeNavigation();
  const utils = renderWithApp(
    <BookingScreen
      navigation={navigation as never}
      route={{ key: 'k', name: 'Booking', params: undefined } as never}
    />,
    { routes: routes(overrides) },
  );
  return { navigation, ...utils };
}

const SLOW = { timeout: 10_000 };

describe('assistente de agendamento', () => {
  it('só avança quando há escolha e anuncia o passo atual', async () => {
    setup();
    expect(await screen.findByText('Passo 1 de 5: Veículo', {}, SLOW)).toBeTruthy();
    const next = screen.getByRole('button', { name: 'Continuar' });
    expect(next.props.accessibilityState.disabled).toBe(true);

    fireEvent.press(
      await screen.findByRole('button', { name: /Fiat Argo, placa A B C 1 D 2 3/ }, SLOW),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Continuar' }).props.accessibilityState.disabled,
      ).toBe(false),
    );
  });

  it('percorre os 5 passos e envia o agendamento com o horário escolhido', async () => {
    const created = jest.fn(() => ({
      status: 201,
      data: { id: 'ap1', status: 'CONFIRMED', startsAt: SLOT_A },
    }));
    const { navigation, calls } = setup({ 'POST /v1/appointments': created });

    fireEvent.press(await screen.findByRole('button', { name: /Fiat Argo/ }, SLOW));
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    fireEvent.press(await screen.findByRole('checkbox', { name: /Lavagem simples/ }, SLOW));
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('Passo 3 de 5: Data')).toBeTruthy();
    fireEvent.press(screen.getAllByRole('radio')[1]!);
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    fireEvent.press(
      await screen.findByRole('radio', { name: '09:00, segunda-feira, 3 de junho' }, SLOW),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('Confira seu agendamento')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Confirmar agendamento' }));

    await waitFor(() => expect(navigation.replace).toHaveBeenCalled());
    const post = calls.find((c) => c.method === 'POST' && c.path === '/v1/appointments');
    expect(post?.body).toMatchObject({
      vehicleId: 'v1',
      serviceIds: ['s1'],
      startsAt: SLOT_A,
    });
    expect(navigation.replace).toHaveBeenCalledWith('BookingConfirmation', {
      appointmentId: 'ap1',
    });
  });

  it('impede combinar serviços de tipos de atendimento diferentes (BR-04)', async () => {
    setup();
    fireEvent.press(await screen.findByRole('button', { name: /Fiat Argo/ }, SLOW));
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    fireEvent.press(await screen.findByRole('checkbox', { name: /Lavagem simples/ }, SLOW));
    const incompatible = await screen.findByRole('checkbox', { name: /Troca de óleo/ });
    expect(incompatible.props.accessibilityState.disabled).toBe(true);
    expect(incompatible.props.accessibilityLabel).toMatch(/indisponível junto aos serviços/);
  });

  it('volta ao horário e avisa quando o horário foi tomado por outro cliente', async () => {
    setup({
      'POST /v1/appointments': {
        status: 409,
        data: { error: { code: 'SLOT_UNAVAILABLE', message: 'x' } },
      },
    });

    fireEvent.press(await screen.findByRole('button', { name: /Fiat Argo/ }, SLOW));
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.press(await screen.findByRole('checkbox', { name: /Lavagem simples/ }, SLOW));
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Passo 3 de 5: Data');
    fireEvent.press(screen.getAllByRole('radio')[0]!);
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.press(await screen.findByRole('radio', { name: /09:00/ }, SLOW));
    fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Confirmar agendamento' }));

    expect(
      await screen.findByText('Esse horário não está mais disponível.', {}, SLOW),
    ).toBeTruthy();
    expect(screen.getByText('Passo 4 de 5: Horário')).toBeTruthy();
  });
});
