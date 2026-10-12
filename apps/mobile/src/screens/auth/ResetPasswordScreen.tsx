import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppButton } from '../../components/AppButton';
import { BrandHeader } from '../../components/BrandHeader';
import { AppTextField } from '../../components/AppTextField';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { LinkButton } from '../../components/LinkButton';
import { PasswordInput } from '../../components/PasswordInput';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useResetPassword } from '../../hooks/useAuthForms';
import type { AuthStackParamList } from '../../navigation/types';

export function ResetPasswordScreen({
  navigation,
  route,
}: NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>) {
  const form = useResetPassword(route.params?.token);

  return (
    <Screen centered>
      <BrandHeader centered />
      <ScreenTitle align="center">Criar nova senha</ScreenTitle>
      <FeedbackMessage message={form.formError} />
      {form.done ? (
        <>
          <FeedbackMessage kind="success" message="Senha redefinida. Entre com a nova senha." />
          <AppButton title="Ir para entrar" onPress={() => navigation.navigate('Login')} />
        </>
      ) : (
        <>
          {route.params?.token ? null : (
            <AppTextField
              label="Código do e-mail"
              value={form.token}
              onChangeText={form.setToken}
              error={form.errors.token}
              autoCapitalize="none"
              autoCorrect={false}
            />
          )}
          <PasswordInput
            label="Nova senha"
            value={form.password}
            onChangeText={form.setPassword}
            error={form.errors.password}
            hint="De 8 a 72 caracteres."
            autoComplete="new-password"
            returnKeyType="go"
            onSubmitEditing={form.onSubmit}
          />
          <AppButton
            title="Salvar nova senha"
            onPress={form.onSubmit}
            loading={form.loading}
            loadingLabel="Salvando"
          />
          <LinkButton
            centered
            title="Voltar para entrar"
            onPress={() => navigation.navigate('Login')}
          />
        </>
      )}
    </Screen>
  );
}
