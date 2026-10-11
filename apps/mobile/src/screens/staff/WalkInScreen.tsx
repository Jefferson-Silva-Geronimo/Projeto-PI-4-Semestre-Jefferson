import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppCheckbox } from '../../components/AppCheckbox';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { CustomerPicker } from '../../components/CustomerPicker';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { Section } from '../../components/Section';
import { useServices } from '../../hooks/useCatalog';
import { useCustomer, useWalkIn } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import type { Customer } from '../../types/api';
import { formatCurrency, formatTime } from '../../utils/format';
import { maskPlate } from '../../utils/plate';

/** RF-AGE-09: atendimento sem hora marcada, com previsão de início. */
export function WalkInScreen({
  navigation,
}: NativeStackScreenProps<StaffStackParamList, 'WalkIn'>) {
  const { colors } = useTheme();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const detail = useCustomer(customer?.id ?? '');
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [km, setKm] = useState('');
  const walkIn = useWalkIn();

  const vehicle = detail.data?.vehicles.find((v) => v.id === vehicleId);
  const services = useServices(
    { vehicleCategory: vehicle?.category ?? null },
    { enabled: !!vehicle },
  );
  const bayType = services.data?.find((s) => serviceIds.includes(s.id))?.bayType;

  function submit() {
    if (!customer || !vehicleId || serviceIds.length === 0) return;
    walkIn.mutate({
      customerId: customer.id,
      vehicleId,
      serviceIds,
      odometerKm: km ? Number(km) : undefined,
    });
  }

  if (walkIn.isSuccess) {
    const result = walkIn.data;
    return (
      <Screen>
        <ScreenTitle>Atendimento registrado</ScreenTitle>
        <Text style={{ color: colors.textPrimary, fontSize: 18 }}>
          {result.startsImmediately
            ? 'Pode iniciar agora.'
            : `Previsão de início às ${formatTime(result.estimatedStartAt)}.`}
        </Text>
        <AppButton
          title="Abrir ordem de serviço"
          onPress={() => navigation.replace('StaffWorkOrder', { id: result.workOrder.id })}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenTitle>Atendimento sem hora marcada</ScreenTitle>
      <FeedbackMessage message={walkIn.error?.message} />
      <Section title="Cliente">
        <CustomerPicker
          selected={customer}
          onSelect={(next) => {
            setCustomer(next);
            setVehicleId(null);
            setServiceIds([]);
          }}
        />
        <AppButton
          title="Cadastrar cliente de balcão"
          variant="secondary"
          onPress={() => navigation.navigate('NewCustomer')}
        />
      </Section>

      {detail.data ? (
        <Section title="Veículo">
          <ChoiceChips
            groupLabel="Veículo do cliente"
            value={vehicleId}
            onChange={(id) => {
              setVehicleId(id);
              setServiceIds([]);
            }}
            options={detail.data.vehicles.map((v) => ({
              value: v.id,
              label: `${v.make} ${v.model}`,
              description: maskPlate(v.plate),
            }))}
          />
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
                  service.price ? ` · ${formatCurrency(service.price.priceInCents)}` : ''
                }${allowed ? '' : ' (outro tipo de atendimento)'}`}
                checked={checked}
                onChange={(value) => {
                  if (!allowed) return;
                  setServiceIds((current) =>
                    value ? [...current, service.id] : current.filter((id) => id !== service.id),
                  );
                }}
              />
            );
          })}
          <AppTextField
            label="Quilometragem"
            value={km}
            onChangeText={(text) => setKm(text.replace(/\D/g, ''))}
            keyboardType="number-pad"
          />
          <AppButton
            title="Registrar atendimento"
            onPress={submit}
            disabled={serviceIds.length === 0}
            loading={walkIn.isPending}
            loadingLabel="Registrando"
          />
        </Section>
      ) : null}
    </Screen>
  );
}
