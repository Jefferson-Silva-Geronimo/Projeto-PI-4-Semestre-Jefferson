import { createGuestCustomerSchema } from '@autocenter/contracts';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import '../../setupZod';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useCreateGuest } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';

export function NewCustomerScreen({
  navigation,
}: NativeStackScreenProps<StaffStackParamList, 'NewCustomer'>) {
  const create = useCreateGuest();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const parsed = createGuestCustomerSchema.safeParse({
      name,
      phone,
      ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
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
    create.mutate(parsed.data, {
      onSuccess: (customer) => navigation.replace('CustomerDetail', { id: customer.id }),
    });
  }

  return (
    <Screen>
      <ScreenTitle>Cliente de balcão</ScreenTitle>
      <FeedbackMessage message={create.error?.message} />
      <AppTextField label="Nome completo" value={name} onChangeText={setName} error={errors.name} />
      <AppTextField
        label="Telefone com DDD"
        value={phone}
        onChangeText={setPhone}
        error={errors.phone}
        keyboardType="phone-pad"
      />
      <AppTextField
        label="E-mail (opcional)"
        hint="Permite que o cliente assuma a conta depois"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <AppButton
        title="Cadastrar"
        onPress={submit}
        loading={create.isPending}
        loadingLabel="Salvando"
      />
    </Screen>
  );
}
