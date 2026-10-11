import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { TimeSlotPicker } from '../../components/TimeSlotPicker';
import { useApiMutation, useApiQuery } from '../../hooks/useApiQuery';
import { useAppointment, BOOKING_DAYS } from '../../hooks/useAppointments';
import { queryKeys } from '../../queryKeys';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import type { Appointment, Availability } from '../../types/api';
import { formatDateTime, localDateLabel, localDateString } from '../../utils/format';

/** RF-AGE-05: remarcar mantendo os serviços; o horário antigo só é liberado se o novo for aceito. */
export function RescheduleScreen({
  navigation,
  route,
}: NativeStackScreenProps<ClientStackParamList, 'Reschedule'>) {
  const { id } = route.params;
  const { colors } = useTheme();
  const appointment = useAppointment(id);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const days = useMemo(
    () => Array.from({ length: BOOKING_DAYS }, (_, i) => localDateString(i)),
    [],
  );

  const data = appointment.data;
  const availability = useApiQuery<Availability>(
    queryKeys.availability({ reschedule: id, date }),
    async (api) =>
      (
        await api.get<Availability>(
          `/v1/availability?vehicleId=${data!.vehicle.id}&serviceIds=${data!.items
            .map((item) => item.serviceId)
            .join(',')}&date=${date}`,
        )
      ).data,
    { enabled: !!data && !!date, staleTime: 0 },
  );

  const move = useApiMutation<void, Appointment>(
    async (api) =>
      (await api.patch<Appointment>(`/v1/appointments/${id}/reschedule`, { startsAt: slot })).data,
    { invalidate: [['appointments']] },
  );

  if (appointment.isLoading) {
    return (
      <Screen>
        <LoadingIndicator />
      </Screen>
    );
  }
  if (appointment.error || !data) {
    return (
      <Screen>
        <ErrorState
          message={appointment.error?.message ?? 'Agendamento não encontrado.'}
          onRetry={() => appointment.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenTitle>Remarcar agendamento</ScreenTitle>
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
        Horário atual: {formatDateTime(data.startsAt)}. Os serviços continuam os mesmos.
      </Text>
      <FeedbackMessage message={move.error?.message} />
      <ChoiceChips
        groupLabel="Nova data"
        value={date}
        onChange={(day) => {
          setDate(day);
          setSlot(null);
        }}
        options={days.map((day) => ({
          value: day,
          label: `${day.slice(8)}/${day.slice(5, 7)}`,
          description: localDateLabel(day),
        }))}
      />
      {date ? (
        availability.isLoading ? (
          <LoadingIndicator />
        ) : (
          <TimeSlotPicker slots={availability.data?.slots ?? []} value={slot} onChange={setSlot} />
        )
      ) : null}
      <AppButton
        title="Confirmar nova data"
        disabled={!slot}
        loading={move.isPending}
        loadingLabel="Remarcando"
        onPress={() =>
          move.mutate(undefined, {
            onSuccess: () => navigation.replace('AppointmentDetail', { id }),
          })
        }
      />
    </Screen>
  );
}
