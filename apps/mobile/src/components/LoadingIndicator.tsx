import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { ptBR } from '../i18n/pt-BR';
import { useTheme } from '../theme/ThemeContext';

export function LoadingIndicator({ label = ptBR.common.loading }: { label?: string }) {
  const { colors } = useTheme();

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      aria-busy
      accessibilityLiveRegion={Platform.OS === 'android' ? 'polite' : 'none'}
      style={{ alignItems: 'center', gap: 8, padding: 16 }}
    >
      <ActivityIndicator color={colors.primary} importantForAccessibility="no" />
      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>{label}</Text>
    </View>
  );
}
