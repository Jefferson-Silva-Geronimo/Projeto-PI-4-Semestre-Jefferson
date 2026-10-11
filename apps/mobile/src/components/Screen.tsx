import type { ReactNode } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';

interface ScreenProps {
  children: ReactNode;
  /** `false` para telas com lista própria (FlatList) que gerenciam a rolagem. */
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Contêiner de tela: área segura, fundo do tema e rolagem. Sem `numberOfLines` fixo nem altura
 * fixa, para suportar texto a 200% e paisagem (A11Y-11/12).
 */
export function Screen({ children, scroll = true, contentStyle }: ScreenProps) {
  const { colors, spacing } = useTheme();
  const padding = { padding: spacing.lg, gap: spacing.lg };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[padding, { flexGrow: 1 }, contentStyle]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, padding, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}
