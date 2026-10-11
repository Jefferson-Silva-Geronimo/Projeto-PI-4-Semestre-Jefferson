import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { vehicleInputSchema } from '@autocenter/contracts';
import '../../setupZod';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { PlateInput } from '../../components/PlateInput';
import { Screen } from '../../components/Screen';
import { InfoRow, Section } from '../../components/Section';
import { ScreenTitle } from '../../components/ScreenTitle';
import { VehicleCard } from '../../components/VehicleCard';
import { useAddCustomerVehicle, useCustomer } from '../../hooks/useStaff';
import { VEHICLE_CATEGORY_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';

export function CustomerDetailScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'CustomerDetail'>) {
  const { id } = route.params;
  const customer = useCustomer(id);
  const addVehicle = useAddCustomerVehicle(id);
  const { colors } = useTheme();
  const [adding, setAdding] = useState(false);
  const [plate, setPlate] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [color, setColor] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (customer.isLoading) {
    return (
      <Screen>
        <LoadingIndicator />
      </Screen>
    );
  }
  if (customer.error || !customer.data) {
    return (
      <Screen>
        <ErrorState
          message={customer.error?.message ?? 'Cliente não encontrado.'}
          onRetry={() => customer.refetch()}
        />
      </Screen>
    );
  }
  const data = customer.data;

  function saveVehicle() {
    const parsed = vehicleInputSchema.safeParse({
      plate,
      make,
      model,
      year: Number(year),
      color,
      category: category ?? undefined,
    });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '_');
        if (!(key in found)) found[key] = issue.message;
      }
      setErrors(found);
      return;
    }
    setErrors({});
    addVehicle.mutate(parsed.data as never, {
      onSuccess: () => {
        setAdding(false);
        setPlate('');
        setMake('');
        setModel('');
        setYear('');
        setColor('');
        setCategory(null);
        customer.refetch();
      },
    });
  }

  return (
    <Screen>
      <ScreenTitle>{data.name}</ScreenTitle>
      <Section title="Contato">
        {data.phone ? <InfoRow label="Telefone" value={data.phone} /> : null}
        {data.email ? <InfoRow label="E-mail" value={data.email} /> : null}
        {data.isGuest ? (
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
            Cadastro de balcão: o cliente pode assumir a conta ao se cadastrar com o mesmo e-mail.
          </Text>
        ) : null}
      </Section>

      <Section title="Veículos">
        {data.vehicles.length === 0 ? (
          <Text style={{ color: colors.textSecondary, fontSize: 16 }}>Nenhum veículo.</Text>
        ) : (
          data.vehicles.map((vehicle) => <VehicleCard key={vehicle.id} vehicle={vehicle} />)
        )}
        {adding ? (
          <>
            <FeedbackMessage message={addVehicle.error?.message} />
            <PlateInput value={plate} onChange={setPlate} error={errors.plate} />
            <AppTextField label="Marca" value={make} onChangeText={setMake} error={errors.make} />
            <AppTextField
              label="Modelo"
              value={model}
              onChangeText={setModel}
              error={errors.model}
            />
            <AppTextField
              label="Ano"
              value={year}
              onChangeText={(t) => setYear(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={4}
              error={errors.year}
            />
            <AppTextField label="Cor" value={color} onChangeText={setColor} error={errors.color} />
            <ChoiceChips
              groupLabel="Categoria"
              value={category}
              onChange={setCategory}
              options={Object.entries(VEHICLE_CATEGORY_LABEL).map(([value, label]) => ({
                value,
                label,
              }))}
            />
            <FeedbackMessage message={errors.category} />
            <AppButton
              title="Salvar veículo"
              onPress={saveVehicle}
              loading={addVehicle.isPending}
              loadingLabel="Salvando"
            />
          </>
        ) : (
          <AppButton
            title="Adicionar veículo"
            variant="secondary"
            onPress={() => setAdding(true)}
          />
        )}
      </Section>

      <AppButton
        title="Agendar para este cliente"
        onPress={() => navigation.navigate('NewAppointment', { customerId: id })}
      />
      <AppButton
        title="Atender sem hora marcada"
        variant="secondary"
        onPress={() => navigation.navigate('WalkIn', { customerId: id })}
      />
    </Screen>
  );
}
