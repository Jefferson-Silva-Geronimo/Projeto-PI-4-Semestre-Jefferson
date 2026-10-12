import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useRef } from 'react';
import type { TextInput } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { BrandHeader } from '../../components/BrandHeader';
import { AppCheckbox } from '../../components/AppCheckbox';
import { AppTextField } from '../../components/AppTextField';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { LinkButton } from '../../components/LinkButton';
import { PasswordInput } from '../../components/PasswordInput';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useRegister } from '../../hooks/useAuthForms';
import type { AuthStackParamList } from '../../navigation/types';

export function RegisterScreen({
  navigation,
}: NativeStackScreenProps<AuthStackParamList, 'Register'>) {
  const form = useRegister();
  const emailRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  return (
    <Screen centered>
      <BrandHeader centered />
      <ScreenTitle align="center">Criar conta</ScreenTitle>
      <FeedbackMessage message={form.formError} />
      <AppTextField
        label="Nome completo"
        value={form.values.name}
        onChangeText={form.setField('name')}
        error={form.errors.name}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <AppTextField
        ref={emailRef}
        label="E-mail"
        value={form.values.email}
        onChangeText={form.setField('email')}
        error={form.errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => phoneRef.current?.focus()}
      />
      <AppTextField
        ref={phoneRef}
        label="Telefone com DDD"
        hint="Exemplo: 11 91234-5678"
        value={form.values.phone}
        onChangeText={form.setField('phone')}
        error={form.errors.phone}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <PasswordInput
        ref={passwordRef}
        label="Senha"
        value={form.values.password}
        onChangeText={form.setField('password')}
        error={form.errors.password}
        hint="De 8 a 72 caracteres."
        autoComplete="new-password"
        returnKeyType="done"
      />
      <AppCheckbox
        label="Li e aceito os termos de uso e a política de privacidade"
        checked={form.acceptTerms}
        onChange={form.setAcceptTerms}
        error={form.errors.acceptTerms}
      />
      <LinkButton
        centered
        title="Ler termos e privacidade"
        onPress={() => navigation.navigate('Terms')}
      />
      <AppButton
        title="Criar conta"
        onPress={form.onSubmit}
        loading={form.loading}
        loadingLabel="Criando conta"
      />
      <LinkButton centered title="Já tenho conta" onPress={() => navigation.navigate('Login')} />
    </Screen>
  );
}
