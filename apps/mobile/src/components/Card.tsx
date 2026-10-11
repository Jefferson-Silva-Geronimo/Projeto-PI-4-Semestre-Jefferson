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

/** Cartão de lista: borda do tema, alvo ≥ 48 dp quando tocável. */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  highlight,
  style,
}: CardProps) {
  const { colors, sizes, borderWidth } = useTheme();
  const base = {
    minHeight: sizes.minTouch,
    padding: 16,
    gap: 4,
    borderRadius: sizes.radius,
    borderWidth: Math.max(borderWidth, highlight ? 2 : 1),
    borderColor: highlight ? colors.warningText : colors.borderControl,
    backgroundColor: colors.surface,
  } as const;

  if (!onPress) {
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
      style={[base, style]}
    >
      {children}
    </Pressable>
  );
}
