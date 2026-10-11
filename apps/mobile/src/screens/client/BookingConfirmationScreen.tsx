import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useAppointment } from '../../hooks/useAppointments';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatDateLong, formatTime } from '../../utils/format';

export function BookingConfirmationScreen({
  navigation,
  route,
}: NativeStackScreenProps<ClientStackParamList, 'BookingConfirmation'>) {
  const { appointmentId } = route.params;
  const appointment = useAppointment(appointmentId);
  const { colors } = useTheme();

  return (
    <Screen>
      <ScreenTitle>Agendamento realizado</ScreenTitle>
      {appointment.isLoading || !appointment.data ? (
        <LoadingIndicator />
      ) : (
        <>
          <Text style={{ color: colors.textPrimary, fontSize: 18 }}>
            {appointment.data.status === 'SCHEDULED'
              ? 'Recebemos seu pedido. Nossa equipe vai confirmar em breve.'
              : 'Seu horário está confirmado.'}
          </Text>
          <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
            {formatDateLong(appointment.data.startsAt)}, às {formatTime(appointment.data.startsAt)}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
            Você pode cancelar até 2 horas antes. O pagamento é feito na loja.
          </Text>
        </>
      )}
      <AppButton
        title="Ver agendamento"
        onPress={() => navigation.replace('AppointmentDetail', { id: appointmentId })}
      />
      <AppButton
        title="Voltar ao início"
        variant="secondary"
        onPress={() => navigation.popToTop()}
      />
    </Screen>
  );
}
