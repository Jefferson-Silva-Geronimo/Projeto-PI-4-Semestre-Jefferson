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

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={[
        {
          minHeight: sizes.minTouch,
          minWidth: sizes.minTouch,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderRadius: sizes.radius,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: background,
          borderWidth: isPrimary ? 0 : borderWidth,
          borderColor: colors.borderControl,
        },
        style,
      ]}
    >
      <Text style={{ color: foreground, fontSize: 16, fontWeight: '600' }}>
        {loading ? loadingLabel : title}
      </Text>
    </Pressable>
  );
}
