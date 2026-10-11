import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  /** Estado de carregamento: anuncia `loadingLabel` e ignora toques. */
  loading?: boolean;
  loadingLabel?: string;
  /** Contexto extra lido depois do texto visível (A11Y-02). */
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  loadingLabel = 'Carregando',
  accessibilityHint,
  style,
}: AppButtonProps) {
  const { colors, sizes, borderWidth } = useTheme();
  const inactive = disabled || loading;
  const isPrimary = variant === 'primary';

  // Desabilitado muda fundo e texto, sem `opacity` (A11Y-06).
  const background = inactive ? colors.disabledBg : isPrimary ? colors.primary : colors.surface;
  const foreground = inactive ? colors.disabledText : isPrimary ? colors.onPrimary : colors.primary;
  const border = inactive ? colors.disabledBg : isPrimary ? colors.primary : colors.borderControl;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      aria-disabled={inactive}
      aria-busy={loading}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 52,
          minWidth: sizes.minTouch,
          paddingHorizontal: 20,
          paddingVertical: 12,
          borderRadius: sizes.radius,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: background,
          borderWidth: Math.max(borderWidth, 1.5),
          borderColor: border,
          // Retorno de toque sem usar opacity (que reduziria o contraste).
          transform: [{ scale: pressed && !inactive ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      <Text style={{ color: foreground, fontSize: 16, fontWeight: '700' }}>
        {loading ? loadingLabel : title}
      </Text>
    </Pressable>
  );
}
