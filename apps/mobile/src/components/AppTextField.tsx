import { forwardRef, useId } from 'react';
import { Platform, Text, TextInput, View, type TextInputProps } from 'react-native';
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
  const labelId = `${useId()}-label`;

  // Nome acessível do campo (WCAG 2.5.3 Rótulo no nome e 4.1.2 Nome, função, valor).
  // Android/web: `accessibilityLabel` vira contentDescription num campo editável e o TalkBack pode
  // ler o rótulo no lugar do texto digitado (achado do Accessibility Scanner). Por isso o rótulo
  // visível é associado por `aria-labelledby` (mapeado para accessibilityLabelledBy no Android).
  // iOS: não há accessibilityLabelledBy e o VoiceOver lê rótulo + valor, então mantém o label.
  const labelProps: TextInputProps =
    Platform.OS === 'ios' ? { accessibilityLabel: label } : { 'aria-labelledby': labelId };

  return (
    <View style={{ gap: 4 }}>
      <Text
        nativeID={labelId}
        style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}
      >
        {label}
      </Text>
      <TextInput
        ref={ref}
        {...labelProps}
        accessibilityHint={hint}
        accessibilityState={{ disabled: inputProps.editable === false }}
        placeholderTextColor={colors.textMuted}
        // Atenção: passar `accessibilityLabel` em inputProps reintroduz o problema no Android.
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
