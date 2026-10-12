import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/**
 * Marca do app no topo das telas de acesso. O selo é decorativo e fica oculto ao leitor.
 * Com `centered`, selo e textos ficam empilhados e centralizados.
 */
export function BrandHeader({ centered = false }: { centered?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: centered ? 'column' : 'row',
        alignItems: 'center',
        gap: centered ? 12 : 12,
        paddingTop: 8,
      }}
    >
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{
          width: centered ? 64 : 48,
          height: centered ? 64 : 48,
          borderRadius: centered ? 18 : 14,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: colors.onPrimary, fontSize: centered ? 26 : 20, fontWeight: '900' }}>
          AC
        </Text>
      </View>
      <View style={{ alignItems: centered ? 'center' : 'flex-start' }}>
        <Text style={{ color: colors.textPrimary, fontSize: 22, fontWeight: '800' }}>
          AutoCenter
        </Text>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: 14,
            textAlign: centered ? 'center' : 'left',
          }}
        >
          Centro automotivo e lava-rápido
        </Text>
      </View>
    </View>
  );
}
