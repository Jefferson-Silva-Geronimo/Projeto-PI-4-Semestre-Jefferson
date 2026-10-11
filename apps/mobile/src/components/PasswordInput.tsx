import { forwardRef, useState } from 'react';
import { Pressable, Text, View, type TextInput } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { AppTextField } from './AppTextField';

interface PasswordInputProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  hint?: string;
  /** `new-password` ao criar/trocar senha; `current-password` ao entrar. */
  autoComplete?: 'current-password' | 'new-password';
  onSubmitEditing?: () => void;
  returnKeyType?: 'next' | 'done' | 'go';
}

/**
 * Campo de senha: permite colar e usar gerenciador de senhas (A11Y-18) e tem botão acessível
 * para mostrar/ocultar.
 */
export const PasswordInput = forwardRef<TextInput, PasswordInputProps>(function PasswordInput(
  { label, autoComplete = 'current-password', ...rest },
  ref,
) {
  const { colors, sizes } = useTheme();
  const [visible, setVisible] = useState(false);

  return (
    <View style={{ gap: 8 }}>
      <AppTextField
        ref={ref}
        label={label}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete === 'new-password' ? 'new-password' : 'current-password'}
        textContentType={autoComplete === 'new-password' ? 'newPassword' : 'password'}
        {...rest}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: visible }}
        onPress={() => setVisible((current) => !current)}
        style={{ minHeight: sizes.minTouch, justifyContent: 'center', alignSelf: 'flex-start' }}
      >
        <Text style={{ color: colors.primary, fontSize: 16, fontWeight: '600' }}>
          {visible ? 'Ocultar senha' : 'Mostrar senha'}
        </Text>
      </Pressable>
    </View>
  );
});
