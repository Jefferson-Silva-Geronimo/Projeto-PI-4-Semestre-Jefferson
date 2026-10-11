import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppCheckbox } from '../../components/AppCheckbox';
import { ChoiceChips } from '../../components/ChoiceChips';
import { CustomerPicker } from '../../components/CustomerPicker';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { Section } from '../../components/Section';
import { TimeSlotPicker } from '../../components/TimeSlotPicker';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useServices } from '../../hooks/useCatalog';
import { useCreateCounterAppointment, useCustomer } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import type { Availability, Customer } from '../../types/api';
import {
  formatCurrency,
  formatDuration,
  localDateLabel,
  localDateString,
} from '../../utils/format';
import { maskPlate } from '../../utils/plate';

const SOURCES = [
  { value: 'COUNTER', label: 'Balcão' },
  { value: 'PHONE', label: 'Telefone' },
];

/** RF-AGE-07: agendamento criado pela equipe em nome do cliente. */
export function NewAppointmentScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'NewAppointment'>) {
  const { colors } = useTheme();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const customerId = customer?.id ?? route.params?.customerId;
  const detail = useCustomer(customerId ?? '');
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [source, setSource] = useState<'COUNTER' | 'PHONE'>('COUNTER');
  const create = useCreateCounterAppointment();

  const vehicle = detail.data?.vehicles.find((v) => v.id === vehicleId);
  const services = useServices(
    { vehicleCategory: vehicle?.category ?? null },
    { enabled: !!vehicle },
  );
  const bayType = services.data?.find((s) => serviceIds.includes(s.id))?.bayType;
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => localDateString(i)), []);

  const availability = useApiQuery<Availability>(
    ['staff', 'availability', vehicleId, serviceIds, date],
    async (api) =>
      (
        await api.get<Availability>(
          `/v1/availability?vehicleId=${vehicleId}&serviceIds=${serviceIds.join(',')}&date=${date}`,
        )
      ).data,
    { enabled: !!vehicleId && serviceIds.length > 0 && !!date, staleTime: 0 },
  );

  function submit() {
    if (!customerId || !vehicleId || !slot) return;
    create.mutate(
      { customerId, vehicleId, serviceIds, startsAt: slot, source },
      {
        onSuccess: (appointment) => navigation.replace('StaffAppointment', { id: appointment.id }),
      },
    );
  }

  return (
    <Screen>
      <ScreenTitle>Novo agendamento</ScreenTitle>
      <FeedbackMessage message={create.error?.message} />

      <Section title="Cliente">
        <CustomerPicker
          selected={customer}
          onSelect={(next) => {
            setCustomer(next);
            setVehicleId(null);
            setServiceIds([]);
            setSlot(null);
          }}
        />
        {customerId ? null : (
          <AppButton
            title="Cadastrar cliente de balcão"
            variant="secondary"
            onPress={() => navigation.navigate('NewCustomer')}
          />
        )}
      </Section>

      {customerId && detail.data ? (
        <Section title="Veículo">
          {detail.data.vehicles.length === 0 ? (
            <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
              O cliente não tem veículos. Cadastre pelo detalhe do cliente.
            </Text>
          ) : (
            <ChoiceChips
              groupLabel="Veículo do cliente"
              value={vehicleId}
              onChange={(id) => {
                setVehicleId(id);
                setServiceIds([]);
                setSlot(null);
              }}
              options={detail.data.vehicles.map((v) => ({
                value: v.id,
                label: `${v.make} ${v.model}`,
                description: maskPlate(v.plate),
              }))}
            />
          )}
        </Section>
      ) : null}

      {vehicle ? (
        <Section title="Serviços">
          {services.data?.map((service) => {
            const checked = serviceIds.includes(service.id);
            const allowed = !bayType || service.bayType === bayType || checked;
            return (
              <AppCheckbox
                key={service.id}
                label={`${service.name}${
                  service.price
                    ? ` · ${formatCurrency(service.price.priceInCents)} · ${formatDuration(service.price.durationMinutes)}`
                    : ''
                }${allowed ? '' : ' (outro tipo de atendimento)'}`}
                checked={checked}
                onChange={(value) => {
                  if (!allowed) return;
                  setSlot(null);
                  setServiceIds((current) =>
                    value ? [...current, service.id] : current.filter((id) => id !== service.id),
                  );
                }}
              />
            );
          })}
        </Section>
      ) : null}

      {serviceIds.length > 0 ? (
        <Section title="Data e horário">
          <ChoiceChips
            groupLabel="Data"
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
            <TimeSlotPicker
              slots={availability.data?.slots ?? []}
              value={slot}
              onChange={setSlot}
            />
          ) : null}
        </Section>
      ) : null}

      {slot ? (
        <Section title="Origem">
          <ChoiceChips
            groupLabel="Como o cliente pediu"
            options={SOURCES}
            value={source}
            onChange={(value) => setSource(value as 'COUNTER' | 'PHONE')}
          />
          <AppButton
            title="Criar agendamento"
            onPress={submit}
            loading={create.isPending}
            loadingLabel="Agendando"
          />
        </Section>
      ) : null}
    </Screen>
  );
}
