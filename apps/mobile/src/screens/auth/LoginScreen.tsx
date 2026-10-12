import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useRef } from 'react';
import { View, type TextInput } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { BrandHeader } from '../../components/BrandHeader';
import { AppTextField } from '../../components/AppTextField';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { LinkButton } from '../../components/LinkButton';
import { PasswordInput } from '../../components/PasswordInput';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useLogin } from '../../hooks/useAuthForms';
import type { AuthStackParamList } from '../../navigation/types';

export function LoginScreen({ navigation }: NativeStackScreenProps<AuthStackParamList, 'Login'>) {
  const form = useLogin();
  const passwordRef = useRef<TextInput>(null);

  return (
    <Screen centered>
      <BrandHeader centered />
      <ScreenTitle align="center">Entrar</ScreenTitle>
      <FeedbackMessage message={form.formError} />
      <AppTextField
        label="E-mail"
        value={form.email}
        onChangeText={form.setEmail}
        error={form.errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <PasswordInput
        ref={passwordRef}
        label="Senha"
        value={form.password}
        onChangeText={form.setPassword}
        error={form.errors.password}
        returnKeyType="go"
        onSubmitEditing={form.onSubmit}
      />
      <AppButton
        title="Entrar"
        onPress={form.onSubmit}
        loading={form.loading}
        loadingLabel="Entrando"
      />
      <View style={{ gap: 0 }}>
        <LinkButton
          centered
          title="Esqueci minha senha"
          onPress={() => navigation.navigate('ForgotPassword')}
        />
        <LinkButton centered title="Criar conta" onPress={() => navigation.navigate('Register')} />
      </View>
    </Screen>
  );
}
