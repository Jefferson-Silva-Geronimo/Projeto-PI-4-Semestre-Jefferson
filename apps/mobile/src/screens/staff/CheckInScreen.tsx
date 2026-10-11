import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { DamageEditor, type DamageEntry } from '../../components/DamageEditor';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useCheckIn } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';

const FUEL = ['0', '25', '50', '75', '100'].map((value) => ({
  value,
  label: value === '0' ? 'Reserva' : `${value}%`,
}));

/** RF-OS-01/02: recebimento do veículo — km, combustível, pertences e avarias. */
export function CheckInScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'CheckIn'>) {
  const { appointmentId } = route.params;
  const checkIn = useCheckIn();
  const [km, setKm] = useState('');
  const [fuel, setFuel] = useState<string | null>(null);
  const [belongings, setBelongings] = useState('');
  const [notes, setNotes] = useState('');
  const [damages, setDamages] = useState<DamageEntry[]>([]);

  function submit() {
    checkIn.mutate(
      {
        appointmentId,
        odometerKm: km ? Number(km) : undefined,
        fuelLevel: fuel === null ? undefined : Number(fuel),
        belongings: belongings.trim() || undefined,
        checkInNotes: notes.trim() || undefined,
        damages: damages.length > 0 ? damages : undefined,
      },
      { onSuccess: (workOrder) => navigation.replace('StaffWorkOrder', { id: workOrder.id }) },
    );
  }

  return (
    <Screen>
      <ScreenTitle>Check-in do veículo</ScreenTitle>
      <FeedbackMessage message={checkIn.error?.message} />
      <AppTextField
        label="Quilometragem"
        value={km}
        onChangeText={(text) => setKm(text.replace(/\D/g, ''))}
        keyboardType="number-pad"
      />
      <ChoiceChips
        groupLabel="Nível de combustível"
        options={FUEL}
        value={fuel}
        onChange={setFuel}
      />
      <AppTextField
        label="Pertences no veículo"
        value={belongings}
        onChangeText={setBelongings}
        multiline
      />
      <AppTextField label="Observações" value={notes} onChangeText={setNotes} multiline />
      <DamageEditor value={damages} onChange={setDamages} />
      <AppButton
        title="Concluir check-in"
        onPress={submit}
        loading={checkIn.isPending}
        loadingLabel="Registrando"
      />
    </Screen>
  );
}
