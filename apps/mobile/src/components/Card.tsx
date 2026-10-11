import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface CardProps {
  children: ReactNode;
  /** Torna o cartão um botão. Use `accessibilityLabel` com a descrição completa. */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  highlight?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Cartão de lista: superfície elevada com borda; alvo ≥ 48 dp quando tocável. */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  highlight,
  style,
}: CardProps) {
  const { colors, sizes, borderWidth, name } = useTheme();
  const interactive = !!onPress;
  const base: ViewStyle = {
    minHeight: sizes.minTouch,
    padding: 16,
    gap: 6,
    borderRadius: sizes.radius,
    borderWidth: Math.max(borderWidth, highlight ? 2 : 1),
    // Cartão tocável tem borda de controle (3:1); o estático usa o divisor discreto.
    borderColor: highlight
      ? colors.warningText
      : interactive || name === 'highContrast'
        ? colors.borderControl
        : colors.divider,
    backgroundColor: colors.surface,
    ...(name === 'light'
      ? {
          shadowColor: '#0F172A',
          shadowOpacity: 0.06,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 1,
        }
      : {}),
  };

  if (!interactive) {
    return (
      <View
        accessible={!!accessibilityLabel}
        accessibilityLabel={accessibilityLabel}
        style={[base, style]}
      >
        {children}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [
        base,
        { backgroundColor: pressed ? colors.surfaceAlt : colors.surface },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}
