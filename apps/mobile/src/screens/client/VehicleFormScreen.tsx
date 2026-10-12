import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useRef } from 'react';
import { type TextInput } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ErrorState } from '../../components/ListState';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { PlateInput } from '../../components/PlateInput';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useVehicleForm } from '../../hooks/useVehicles';
import { FUEL_LABEL, VEHICLE_CATEGORY_LABEL } from '../../i18n/labels';
import type { ClientStackParamList } from '../../navigation/types';
import { Alert } from '../../utils/confirmDialog';

const categoryOptions = Object.entries(VEHICLE_CATEGORY_LABEL).map(([value, label]) => ({
  value,
  label,
}));
const fuelOptions = Object.entries(FUEL_LABEL).map(([value, label]) => ({ value, label }));

export function VehicleFormScreen({
  navigation,
  route,
}: NativeStackScreenProps<ClientStackParamList, 'VehicleForm'>) {
  const vehicleId = route.params?.id;
  const form = useVehicleForm(
    vehicleId,
    () => navigation.goBack(),
    () => navigation.navigate('Vehicles'),
  );
  const modelRef = useRef<TextInput>(null);
  const yearRef = useRef<TextInput>(null);
  const colorRef = useRef<TextInput>(null);
  const kmRef = useRef<TextInput>(null);

  function confirmDelete() {
    Alert.alert('Excluir veículo', 'Tem certeza? Veículos com histórico são apenas arquivados.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => form.onDelete() },
    ]);
  }

  if (form.loadError)
    return (
      <Screen>
        <ErrorState message={form.loadError.message} />
      </Screen>
    );

  return (
    <Screen>
      <ScreenTitle>{vehicleId ? 'Editar veículo' : 'Novo veículo'}</ScreenTitle>
      <FeedbackMessage message={form.formError} />
      <PlateInput
        value={form.values.plate}
        onChange={(plate) => form.setField('plate', plate)}
        error={form.errors.plate}
      />
      <AppTextField
        label="Marca"
        value={form.values.make}
        onChangeText={(text) => form.setField('make', text)}
        error={form.errors.make}
        returnKeyType="next"
        onSubmitEditing={() => modelRef.current?.focus()}
      />
      <AppTextField
        ref={modelRef}
        label="Modelo"
        value={form.values.model}
        onChangeText={(text) => form.setField('model', text)}
        error={form.errors.model}
        returnKeyType="next"
        onSubmitEditing={() => yearRef.current?.focus()}
      />
      <AppTextField
        ref={yearRef}
        label="Ano"
        value={form.values.year}
        onChangeText={(text) => form.setField('year', text.replace(/\D/g, ''))}
        error={form.errors.year}
        keyboardType="number-pad"
        maxLength={4}
        returnKeyType="next"
        onSubmitEditing={() => colorRef.current?.focus()}
      />
      <AppTextField
        ref={colorRef}
        label="Cor"
        value={form.values.color}
        onChangeText={(text) => form.setField('color', text)}
        error={form.errors.color}
        returnKeyType="next"
        onSubmitEditing={() => kmRef.current?.focus()}
      />
      <ChoiceChips
        groupLabel="Categoria do veículo"
        options={categoryOptions}
        value={form.values.category}
        onChange={(value) => form.setField('category', value as never)}
      />
      <FeedbackMessage message={form.errors.category} />
      <ChoiceChips
        groupLabel="Combustível (opcional)"
        options={fuelOptions}
        value={form.values.fuel}
        onChange={(value) => form.setField('fuel', value as never)}
      />
      <AppTextField
        ref={kmRef}
        label="Quilometragem atual (opcional)"
        value={form.values.odometerKm}
        onChangeText={(text) => form.setField('odometerKm', text.replace(/\D/g, ''))}
        error={form.errors.odometerKm}
        keyboardType="number-pad"
      />
      <AppTextField
        label="Observações (opcional)"
        value={form.values.notes}
        onChangeText={(text) => form.setField('notes', text)}
        error={form.errors.notes}
        multiline
      />
      <AppButton
        title="Salvar veículo"
        onPress={form.onSubmit}
        loading={form.loading}
        loadingLabel="Salvando"
      />
      {vehicleId ? (
        <AppButton title="Excluir veículo" variant="secondary" onPress={confirmDelete} />
      ) : null}
    </Screen>
  );
}
