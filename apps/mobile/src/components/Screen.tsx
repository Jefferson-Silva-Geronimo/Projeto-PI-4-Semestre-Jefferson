import type { ReactNode } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';

interface ScreenProps {
  children: ReactNode;
  /** `false` para telas com lista própria (FlatList) que gerenciam a rolagem. */
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Centraliza o conteúdo na vertical (telas curtas, como as de acesso). */
  centered?: boolean;
}

/**
 * Contêiner de tela: área segura, fundo do tema, rolagem e largura máxima centralizada (em
 * telas largas o conteúdo não se espalha). Sem `numberOfLines` fixo nem altura fixa, para
 * suportar texto a 200% e paisagem (A11Y-11/12).
 */
export function Screen({ children, scroll = true, contentStyle, centered = false }: ScreenProps) {
  const { colors, spacing, sizes } = useTheme();
  const content: ViewStyle = {
    width: '100%',
    maxWidth: sizes.contentMaxWidth,
    padding: spacing.xl - 4,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            alignItems: 'center',
            justifyContent: centered ? 'center' : 'flex-start',
          }}
        >
          <View role="main" style={[content, contentStyle]}>
            {children}
          </View>
        </ScrollView>
      ) : (
        <View style={{ flex: 1, alignItems: 'center' }}>
          <View role="main" style={[content, { flex: 1 }, contentStyle]}>
            {children}
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}
