import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { PasswordInput } from '../../components/PasswordInput';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useEditProfile } from '../../hooks/useProfile';
import type { ClientStackParamList } from '../../navigation/types';

export function EditProfileScreen({
  navigation,
}: NativeStackScreenProps<ClientStackParamList, 'EditProfile'>) {
  const form = useEditProfile(() => navigation.goBack());

  return (
    <Screen>
      <ScreenTitle>Editar perfil</ScreenTitle>
      <FeedbackMessage message={form.formError} />
      <AppTextField
        label="Nome completo"
        value={form.name}
        onChangeText={form.setName}
        error={form.errors.name}
        autoComplete="name"
      />
      <AppTextField
        label="Telefone com DDD"
        value={form.phone}
        onChangeText={form.setPhone}
        error={form.errors.phone}
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      <PasswordInput
        label="Senha atual (só para trocar a senha)"
        value={form.currentPassword}
        onChangeText={form.setCurrentPassword}
        error={form.errors.currentPassword}
      />
      <PasswordInput
        label="Nova senha (opcional)"
        value={form.newPassword}
        onChangeText={form.setNewPassword}
        error={form.errors.newPassword}
        hint="De 8 a 72 caracteres."
        autoComplete="new-password"
      />
      <AppButton
        title="Salvar alterações"
        onPress={form.onSubmit}
        loading={form.loading}
        loadingLabel="Salvando"
      />
    </Screen>
  );
}
