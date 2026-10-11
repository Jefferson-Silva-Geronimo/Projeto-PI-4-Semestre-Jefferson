import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/** Marca do app no topo das telas de acesso. O selo é decorativo e fica oculto ao leitor. */
export function BrandHeader() {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 }}>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{
          width: 48,
          height: 48,
          borderRadius: 14,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: colors.onPrimary, fontSize: 20, fontWeight: '900' }}>AC</Text>
      </View>
      <View>
        <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>
          AutoCenter
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
          Centro automotivo e lava-rápido
        </Text>
      </View>
    </View>
  );
}
