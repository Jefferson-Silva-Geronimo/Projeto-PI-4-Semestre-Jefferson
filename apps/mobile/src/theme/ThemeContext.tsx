import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { palettes, sizes, spacing, type ColorTokens, type ThemeName } from './tokens';

export type ThemePreference = 'system' | ThemeName;

export interface Theme {
  name: ThemeName;
  colors: ColorTokens;
  sizes: typeof sizes;
  spacing: typeof spacing;
  /** Largura de borda dos controles: 2 dp no alto contraste (A11Y-13). */
  borderWidth: number;
}

interface ThemeContextValue {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

export function buildTheme(name: ThemeName): Theme {
  return {
    name,
    colors: palettes[name],
    sizes,
    spacing,
    borderWidth: name === 'highContrast' ? sizes.borderHighContrast : 1,
  };
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: buildTheme('light'),
  preference: 'system',
  setPreference: () => undefined,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>('system');

  const value = useMemo<ThemeContextValue>(() => {
    const name: ThemeName =
      preference === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : preference;
    return { theme: buildTheme(name), preference, setPreference };
  }, [preference, scheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext).theme;
}

export function useThemePreference() {
  const { preference, setPreference } = useContext(ThemeContext);
  return { preference, setPreference };
}
