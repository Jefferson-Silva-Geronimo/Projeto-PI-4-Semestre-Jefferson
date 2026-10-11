import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface AppCheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}

/** Caixa de seleção com papel `checkbox`, estado e alvo ≥ 48 dp; o rótulo faz parte do alvo. */
export function AppCheckbox({ label, checked, onChange, error }: AppCheckboxProps) {
  const { colors, sizes, borderWidth } = useTheme();

  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        aria-checked={checked}
        onPress={() => onChange(!checked)}
        style={{
          minHeight: sizes.minTouch,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <View
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            borderWidth: Math.max(borderWidth, 2),
            borderColor: error ? colors.error : colors.borderControl,
            backgroundColor: checked ? colors.primary : colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {checked ? <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>✓</Text> : null}
        </View>
        <Text style={{ color: colors.textPrimary, fontSize: 16, flex: 1 }}>{label}</Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 14 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
