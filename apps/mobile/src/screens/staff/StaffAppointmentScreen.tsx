import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { PriceSummary } from '../../components/PriceSummary';
import { Screen } from '../../components/Screen';
import { InfoRow, Section } from '../../components/Section';
import { ScreenTitle } from '../../components/ScreenTitle';
import { StatusBadge, type StatusKey } from '../../components/StatusBadge';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useStaffAppointmentStatus } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';
import type { StaffAppointment } from '../../types/api';
import { useTheme } from '../../theme/ThemeContext';
import { formatDateTime, formatDuration } from '../../utils/format';
import { maskPlate } from '../../utils/plate';
import { Alert } from '../../utils/confirmDialog';

const SOURCE: Record<string, string> = { APP: 'Aplicativo', COUNTER: 'Balcão', PHONE: 'Telefone' };

export function StaffAppointmentScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'StaffAppointment'>) {
  const { id } = route.params;
  const { colors } = useTheme();
  const appointment = useApiQuery<StaffAppointment>(
    ['staff', 'appointment', id],
    async (api) => (await api.get<StaffAppointment>(`/v1/staff/appointments/${id}`)).data,
    { staleTime: 0 },
  );
  const setStatus = useStaffAppointmentStatus();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();

  if (appointment.isLoading) {
    return (
      <Screen>
        <LoadingIndicator />
      </Screen>
    );
  }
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

  function change(status: 'CONFIRMED' | 'CANCELLED' | 'NO_SHOW') {
    if (status === 'CANCELLED' && reason.trim().length < 3) {
      setReasonError('Informe o motivo do cancelamento.');
      return;
    }
    setReasonError(undefined);
    setStatus.mutate(
      { id, status, reason: reason.trim() || undefined },
      { onSuccess: () => appointment.refetch() },
    );
  }

  function confirmNoShow() {
    Alert.alert('Não compareceu', 'Registrar que o cliente não compareceu?', [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Registrar', style: 'destructive', onPress: () => change('NO_SHOW') },
    ]);
  }

  return (
    <Screen>
      <ScreenTitle>Agendamento</ScreenTitle>
      <StatusBadge status={data.status as StatusKey} />
      <Section title="Atendimento">
        <InfoRow label="Cliente" value={data.customer.name} />
        {data.customer.phone ? <InfoRow label="Telefone" value={data.customer.phone} /> : null}
        <InfoRow
          label="Veículo"
          value={`${data.vehicle.make} ${data.vehicle.model}, ${maskPlate(data.vehicle.plate)}`}
        />
        <InfoRow label="Horário" value={formatDateTime(data.startsAt)} />
        <InfoRow label="Duração" value={formatDuration(data.durationMinutes)} />
        <InfoRow label="Box" value={data.bay.name} />
        <InfoRow label="Origem" value={SOURCE[data.source] ?? data.source} />
        {data.notes ? <InfoRow label="Observações" value={data.notes} /> : null}
      </Section>

      <PriceSummary
        lines={data.items.map((item) => ({
          key: item.id,
          label: item.serviceName,
          amountInCents: item.priceInCents,
        }))}
        totalInCents={data.totalInCents}
      />

      <FeedbackMessage message={setStatus.error?.message} />
      {data.status === 'SCHEDULED' ? (
        <AppButton
          title="Confirmar agendamento"
          onPress={() => change('CONFIRMED')}
          loading={setStatus.isPending}
        />
      ) : null}
      {data.status === 'CONFIRMED' ? (
        <>
          <AppButton
            title="Fazer check-in"
            onPress={() => navigation.navigate('CheckIn', { appointmentId: id })}
          />
          <AppButton title="Não compareceu" variant="secondary" onPress={confirmNoShow} />
        </>
      ) : null}
      {data.status === 'CHECKED_IN' || data.status === 'IN_PROGRESS' ? (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          O veículo já foi recebido. Acompanhe pela ordem de serviço.
        </Text>
      ) : null}
      {['SCHEDULED', 'CONFIRMED', 'CHECKED_IN'].includes(data.status) ? (
        <>
          <AppTextField
            label="Motivo do cancelamento"
            value={reason}
            onChangeText={setReason}
            error={reasonError}
          />
          <AppButton
            title="Cancelar agendamento"
            variant="secondary"
            onPress={() => change('CANCELLED')}
          />
        </>
      ) : null}
    </Screen>
  );
}
