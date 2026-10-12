import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { BrandHeader } from '../../components/BrandHeader';
import { AppTextField } from '../../components/AppTextField';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { LinkButton } from '../../components/LinkButton';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useForgotPassword } from '../../hooks/useAuthForms';
import type { AuthStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';

export function ForgotPasswordScreen({
  navigation,
}: NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>) {
  const form = useForgotPassword((token) => navigation.navigate('ResetPassword', { token }));
  const { colors } = useTheme();

  return (
    <Screen centered>
      <BrandHeader centered />
      <ScreenTitle align="center">Recuperar senha</ScreenTitle>
      <Text style={{ color: colors.textSecondary, fontSize: 16, textAlign: 'center' }}>
        Informe o e-mail da sua conta para criar uma nova senha.
      </Text>
      <FeedbackMessage message={form.formError} />
      {form.sent ? (
        <FeedbackMessage
          kind="success"
          message="Se o e-mail estiver cadastrado, você receberá as instruções em instantes."
        />
      ) : null}
      <AppTextField
        label="E-mail"
        value={form.email}
        onChangeText={form.setEmail}
        error={form.error}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        returnKeyType="go"
        onSubmitEditing={form.onSubmit}
      />
      <AppButton
        title="Continuar"
        onPress={form.onSubmit}
        loading={form.loading}
        loadingLabel="Verificando"
      />
      <LinkButton
        centered
        title="Já tenho o código"
        onPress={() => navigation.navigate('ResetPassword', {})}
      />
      <LinkButton
        centered
        title="Voltar para entrar"
        onPress={() => navigation.navigate('Login')}
      />
    </Screen>
  );
}
