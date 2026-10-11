import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { PriceSummary } from '../../components/PriceSummary';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { StatusBadge, type StatusKey } from '../../components/StatusBadge';
import { StatusTimeline } from '../../components/StatusTimeline';
import { VehicleCard } from '../../components/VehicleCard';
import { useAppointment, useCancelAppointment } from '../../hooks/useAppointments';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatDateTime, formatDuration } from '../../utils/format';
import { Alert } from '../../utils/confirmDialog';

const FLOW = [
  { key: 'SCHEDULED', label: 'Agendado' },
  { key: 'CONFIRMED', label: 'Confirmado' },
  { key: 'CHECKED_IN', label: 'Veículo recebido' },
  { key: 'IN_PROGRESS', label: 'Em andamento' },
  { key: 'COMPLETED', label: 'Concluído' },
];

export function AppointmentDetailScreen({
  navigation,
  route,
}: NativeStackScreenProps<ClientStackParamList, 'AppointmentDetail'>) {
  const { id } = route.params;
  const appointment = useAppointment(id);
  const cancel = useCancelAppointment(id);
  const { colors } = useTheme();

  if (appointment.isLoading)
    return (
      <Screen>
        <LoadingIndicator />
      </Screen>
    );
  if (appointment.error || !appointment.data) {
    return (
      <Screen>
        <ErrorState
          message={appointment.error?.message ?? 'Agendamento não encontrado.'}
          onRetry={() => appointment.refetch()}
        />
      </Screen>
    );
  }

  const data = appointment.data;
  const closed = data.status === 'CANCELLED' || data.status === 'NO_SHOW';
  const canCancel = data.status === 'SCHEDULED' || data.status === 'CONFIRMED';
  const currentIndex = Math.max(
    FLOW.findIndex((step) => step.key === data.status),
    0,
  );

  function confirmCancel() {
    Alert.alert('Cancelar agendamento', 'Deseja cancelar este agendamento?', [
      { text: 'Manter', style: 'cancel' },
      {
        text: 'Cancelar agendamento',
        style: 'destructive',
        onPress: () => cancel.mutate(undefined, { onSuccess: () => navigation.goBack() }),
      },
    ]);
  }

  return (
    <Screen>
      <ScreenTitle>Agendamento</ScreenTitle>
      <StatusBadge status={data.status as StatusKey} />
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
        {formatDateTime(data.startsAt)}
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
        Duração prevista: {formatDuration(data.durationMinutes)}
      </Text>
      <VehicleCard vehicle={data.vehicle} />
      <PriceSummary
        lines={data.items.map((item) => ({
          key: item.id,
          label: item.serviceName,
          amountInCents: item.priceInCents,
        }))}
        totalInCents={data.totalInCents}
      />

      {!closed ? (
        <View style={{ gap: 8 }}>
          <Text
            accessibilityRole="header"
            style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}
          >
            Andamento
          </Text>
          <StatusTimeline steps={FLOW} currentIndex={currentIndex} />
        </View>
      ) : (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          {data.status === 'NO_SHOW'
            ? 'Você não compareceu no horário combinado.'
            : 'Este agendamento foi cancelado.'}
          {data.cancelReason ? ` Motivo: ${data.cancelReason}` : ''}
        </Text>
      )}

      <FeedbackMessage message={cancel.error?.message} />
      {canCancel ? (
        <AppButton
          title="Remarcar"
          variant="secondary"
          onPress={() => navigation.navigate('Reschedule', { id })}
        />
      ) : null}
      {canCancel ? (
        <AppButton
          title="Cancelar agendamento"
          variant="secondary"
          onPress={confirmCancel}
          loading={cancel.isPending}
          loadingLabel="Cancelando"
        />
      ) : null}
    </Screen>
  );
}
