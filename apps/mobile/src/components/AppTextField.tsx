import { forwardRef } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface AppTextFieldProps extends Omit<TextInputProps, 'style'> {
  /** Rótulo visível, também usado como nome acessível (A11Y-07). */
  label: string;
  /** Erro em texto abaixo do campo. */
  error?: string;
  /** Ajuda lida pelo leitor de tela após o nome. */
  hint?: string;
}

export const AppTextField = forwardRef<TextInput, AppTextFieldProps>(function AppTextField(
  { label, error, hint, ...inputProps },
  ref,
) {
  const { colors, sizes, borderWidth } = useTheme();

  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled: inputProps.editable === false }}
        placeholderTextColor={colors.textMuted}
        {...inputProps}
        style={{
          minHeight: sizes.field,
          borderRadius: sizes.radius,
          borderWidth: borderWidth,
          borderColor: error ? colors.error : colors.borderControl,
          backgroundColor: colors.surface,
          color: colors.textPrimary,
          paddingHorizontal: 12,
          fontSize: 16,
        }}
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 14 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
});
