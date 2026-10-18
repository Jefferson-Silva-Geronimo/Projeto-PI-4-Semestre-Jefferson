import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from '@react-navigation/native';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, type Theme } from '../theme/ThemeContext';

/** Regra do projeto: alvo tocável mínimo de 48 dp (docs/acessibilidade.md). */
export const TAB_BAR_MIN_ITEM_HEIGHT = 48;
export const TAB_BAR_BORDER_WIDTH = 1;
export const TAB_BAR_PADDING_VERTICAL = 6;
/** Altura base (sem área segura): borda + paddings + 48 dp úteis, com folga de 3 dp. */
export const TAB_BAR_BASE_HEIGHT = 64;

/** Tema do React Navigation derivado dos tokens (fundo, cartões e bordas coerentes). */
export function toNavigationTheme(theme: Theme): NavigationTheme {
  const base = theme.name === 'light' ? DefaultTheme : DarkTheme;
  return {
    ...base,
    dark: theme.name !== 'light',
    colors: {
      ...base.colors,
      primary: theme.colors.primary,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.textPrimary,
      border: theme.colors.divider,
      notification: theme.colors.error,
    },
  };
}

/** Cabeçalho das pilhas: segue o tema (sem faixa branca no escuro) e não repete o título. */
export function useStackOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  return {
    headerBackTitle: 'Voltar',
    headerTitle: () => null,
    headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.textPrimary,
    headerTitleStyle: { fontWeight: '700' },
    headerShadowVisible: false,
    contentStyle: { backgroundColor: colors.background },
  };
}

/**
 * Barra de abas legível em telas estreitas (ex.: iPhone 16): altura própria + área segura,
 * ícones removidos (texto sempre visível) e aba ativa indicada por negrito e sublinhado, não só
 * por cor (A11Y-06).
 */
export function useTabOptions(): BottomTabNavigationOptions {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return {
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.textSecondary,
    tabBarStyle: {
      backgroundColor: colors.surface,
      borderTopColor: colors.divider,
      borderTopWidth: TAB_BAR_BORDER_WIDTH,
      height: TAB_BAR_BASE_HEIGHT + insets.bottom,
      paddingTop: TAB_BAR_PADDING_VERTICAL,
      paddingBottom: insets.bottom + TAB_BAR_PADDING_VERTICAL,
    },
    tabBarItemStyle: {
      justifyContent: 'center',
      paddingHorizontal: 0,
      minHeight: TAB_BAR_MIN_ITEM_HEIGHT,
    },
    tabBarIconStyle: { display: 'none' },
    tabBarLabelPosition: 'below-icon',
    tabBarLabel: ({ focused, color, children }) => (
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.5}
        style={{
          color,
          fontSize: 13,
          lineHeight: 18,
          fontWeight: focused ? '800' : '600',
          textDecorationLine: focused ? 'underline' : 'none',
        }}
      >
        {children}
      </Text>
    ),
  };
}
