import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { AppButton } from './AppButton';
import { AppTextField } from './AppTextField';
import { FeedbackMessage } from './FeedbackMessage';
import { StatusBadge } from './StatusBadge';

describe('AppButton', () => {
  it('é encontrado por papel e nome e dispara onPress', () => {
    const onPress = jest.fn();
    render(<AppButton title="Agendar" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Agendar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('ignora toques e anuncia carregamento', () => {
    const onPress = jest.fn();
    render(<AppButton title="Entrar" onPress={onPress} loading loadingLabel="Entrando" />);
    const button = screen.getByRole('button', { name: 'Entrando' });
    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  });

  it('respeita o alvo mínimo de 48 dp', () => {
    render(<AppButton title="OK" onPress={() => undefined} />);
    const style = screen.getByRole('button').props.style;
    const flat = Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity)) : style;
    expect(flat.minHeight).toBeGreaterThanOrEqual(48);
  });
});

describe('AppTextField', () => {
  it('liga rótulo ao campo e mostra erro em texto', () => {
    render(<AppTextField label="E-mail" error="E-mail inválido." onChangeText={() => undefined} />);
    expect(screen.getByLabelText('E-mail')).toBeTruthy();
    expect(screen.getByText('E-mail inválido.')).toBeTruthy();
  });

  describe.each(['android', 'web'] as const)('em %s', (os) => {
    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', os);
    });
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('associa o rótulo por aria-labelledby, sem accessibilityLabel no campo', () => {
      render(
        <AppTextField
          label="E-mail"
          hint="Use o e-mail do cadastro"
          error="E-mail inválido."
          value="ana@exemplo.com"
          onChangeText={() => undefined}
        />,
      );
      const field = screen.getByLabelText('E-mail');
      expect(field.props.accessibilityLabel).toBeUndefined();
      expect(field.props['aria-labelledby']).toBe(screen.getByText('E-mail').props.nativeID);
      expect(field.props.value).toBe('ana@exemplo.com');
      expect(field.props.accessibilityHint).toBe('Use o e-mail do cadastro');
      expect(screen.getByRole('alert')).toHaveTextContent('E-mail inválido.');
    });
  });

  it('mantém accessibilityLabel no iOS e o valor digitado acessível', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    render(<AppTextField label="E-mail" value="ana@exemplo.com" onChangeText={() => undefined} />);
    const field = screen.getByLabelText('E-mail');
    expect(field.props.accessibilityLabel).toBe('E-mail');
    expect(field.props['aria-labelledby']).toBeUndefined();
    expect(screen.getByDisplayValue('ana@exemplo.com')).toBe(field);
    jest.restoreAllMocks();
  });
});

describe('FeedbackMessage', () => {
  it('não renderiza sem mensagem', () => {
    render(<FeedbackMessage />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('expõe a mensagem como alerta', () => {
    render(<FeedbackMessage message="Falha ao salvar." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao salvar.');
  });
});

describe('StatusBadge', () => {
  it('tem texto e nome acessível, não só cor', () => {
    render(<StatusBadge status="AWAITING_APPROVAL" />);
    expect(screen.getByText('Aguardando aprovação')).toBeTruthy();
    expect(screen.getByLabelText('Status: Aguardando aprovação')).toBeTruthy();
  });
});
