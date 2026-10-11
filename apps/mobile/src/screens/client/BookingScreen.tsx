import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Pressable, Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ListState } from '../../components/ListState';
import { PriceSummary } from '../../components/PriceSummary';
import { Screen } from '../../components/Screen';
import { Stepper } from '../../components/Stepper';
import { TimeSlotPicker } from '../../components/TimeSlotPicker';
import { VehicleCard } from '../../components/VehicleCard';
import { BOOKING_STEPS, useBooking } from '../../hooks/useAppointments';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency, formatDateTime, formatDuration, localDateLabel } from '../../utils/format';

/** Assistente de agendamento: veículo → serviços → data → horário → resumo. */
export function BookingScreen({
  navigation,
  route,
}: NativeStackScreenProps<ClientStackParamList, 'Booking'>) {
  const booking = useBooking(route.params?.serviceId);
  const { colors } = useTheme();

  async function confirm() {
    const appointment = await booking.confirm();
    if (appointment) navigation.replace('BookingConfirmation', { appointmentId: appointment.id });
  }

  const dayOptions = booking.days.map((day, index) => {
    const long = localDateLabel(day);
    const [, , dd] = day.split('-');
    const [, mm] = day.split('-');
    return {
      value: day,
      label: `${dd}/${mm}`,
      description: index === 0 ? `hoje, ${long}` : long,
    };
  });

  return (
    <Screen>
      <Stepper steps={[...BOOKING_STEPS]} current={booking.step} />
      <FeedbackMessage message={booking.conflict} />

      {booking.step === 0 ? (
        <View style={{ gap: 12 }}>
          <ListState
            loading={booking.vehicles.isLoading}
            error={booking.vehicles.error}
            isEmpty={(booking.vehicles.data?.length ?? 0) === 0}
            emptyTitle="Cadastre um veículo"
            emptyDescription="Você precisa de um veículo para agendar. Cadastre em Perfil > Meus veículos."
            onRetry={() => booking.vehicles.refetch()}
          >
            {booking.vehicles.data?.map((vehicle) => (
              <VehicleCard
                key={vehicle.id}
                vehicle={vehicle}
                selected={booking.vehicleId === vehicle.id}
                onPress={() => booking.selectVehicle(vehicle.id)}
              />
            ))}
          </ListState>
          <AppButton
            title="Cadastrar outro veículo"
            variant="secondary"
            onPress={() => navigation.navigate('VehicleForm', {})}
          />
        </View>
      ) : null}

      {booking.step === 1 ? (
        <View style={{ gap: 12 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
            Escolha até 5 serviços do mesmo tipo de atendimento.
          </Text>
          <ListState
            loading={booking.services.isLoading}
            error={booking.services.error}
            isEmpty={(booking.services.data?.length ?? 0) === 0}
            emptyTitle="Nenhum serviço disponível para este veículo"
            onRetry={() => booking.services.refetch()}
          >
            {booking.services.data?.map((service) => {
              const checked = booking.serviceIds.includes(service.id);
              const allowed = booking.canAdd(service);
              const detail = service.price
                ? `${formatCurrency(service.price.priceInCents)}, ${formatDuration(service.price.durationMinutes)}`
                : '';
              return (
                <View key={service.id} style={{ gap: 2 }}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked, disabled: !allowed }}
                    aria-checked={checked}
                    aria-disabled={!allowed}
                    accessibilityLabel={`${service.name}, ${detail}${
                      allowed ? '' : ', indisponível junto aos serviços já escolhidos'
                    }`}
                    disabled={!allowed}
                    onPress={() => booking.toggleService(service)}
                    style={{
                      minHeight: 56,
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: checked ? 2 : 1,
                      borderColor: checked ? colors.primary : colors.borderControl,
                      backgroundColor: allowed ? colors.surface : colors.disabledBg,
                    }}
                  >
                    <Text
                      style={{
                        color: allowed ? colors.textPrimary : colors.disabledText,
                        fontSize: 16,
                        fontWeight: '600',
                      }}
                    >
                      {checked ? '✓ ' : ''}
                      {service.name}
                    </Text>
                    <Text
                      style={{
                        color: allowed ? colors.textSecondary : colors.disabledText,
                        fontSize: 14,
                      }}
                    >
                      {detail}
                      {allowed ? '' : ' · não combina com os já escolhidos'}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </ListState>
        </View>
      ) : null}

      {booking.step === 2 ? (
        <ChoiceChips
          groupLabel="Escolha a data"
          options={dayOptions}
          value={booking.date}
          onChange={booking.selectDate}
        />
      ) : null}

      {booking.step === 3 ? (
        <View style={{ gap: 12 }}>
          <Text
            accessibilityRole="header"
            style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}
          >
            {booking.date ? localDateLabel(booking.date) : 'Horário'}
          </Text>
          <ListState
            loading={booking.availability.isLoading}
            error={booking.availability.error}
            isEmpty={false}
            emptyTitle=""
            onRetry={() => booking.availability.refetch()}
          >
            <TimeSlotPicker
              slots={booking.availability.data?.slots ?? []}
              value={booking.slot}
              onChange={booking.selectSlot}
            />
          </ListState>
        </View>
      ) : null}

      {booking.step === 4 ? (
        <View style={{ gap: 12 }}>
          <Text
            accessibilityRole="header"
            style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}
          >
            Confira seu agendamento
          </Text>
          {booking.vehicle ? <VehicleCard vehicle={booking.vehicle} /> : null}
          {booking.slot ? (
            <Text style={{ color: colors.textPrimary, fontSize: 16 }}>
              {formatDateTime(booking.slot)}
              {booking.availability.data
                ? ` · duração ${formatDuration(booking.availability.data.durationMinutes)}`
                : ''}
            </Text>
          ) : null}
          <PriceSummary
            lines={booking.selected.map((service) => ({
              key: service.id,
              label: service.name,
              amountInCents: service.price?.priceInCents ?? 0,
            }))}
            totalInCents={booking.availability.data?.totalInCents ?? 0}
          />
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
            O pagamento é feito na loja, na retirada do veículo.
          </Text>
          <AppTextField
            label="Observações (opcional)"
            value={booking.notes}
            onChangeText={booking.setNotes}
            multiline
          />
          <AppButton
            title="Confirmar agendamento"
            onPress={confirm}
            loading={booking.confirming}
            loadingLabel="Agendando"
          />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
        {booking.step > 0 ? (
          <AppButton
            title="Voltar"
            variant="secondary"
            onPress={booking.back}
            style={{ flex: 1, minWidth: 140 }}
          />
        ) : null}
        {booking.step < BOOKING_STEPS.length - 1 ? (
          <AppButton
            title="Continuar"
            style={{ flex: 1, minWidth: 140 }}
            onPress={booking.next}
            disabled={!booking.canContinue}
            accessibilityHint={booking.canContinue ? undefined : 'Escolha uma opção para continuar'}
          />
        ) : null}
      </View>
    </Screen>
  );
}
