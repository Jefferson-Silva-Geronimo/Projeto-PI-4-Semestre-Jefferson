export interface ColorTokens {
  background: string;
  surface: string;
  /** Fundo de áreas agrupadas (campos de busca, blocos de resumo). */
  surfaceAlt: string;
  /** Linhas divisórias decorativas (não identificam controles). */
  divider: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  error: string;
  success: string;
  warningText: string;
  warningBg: string;
  borderControl: string;
  disabledText: string;
  disabledBg: string;
}

export type ThemeName = 'light' | 'dark' | 'highContrast';

export const lightColors: ColorTokens = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F7',
  divider: '#CBD5E1',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#586A80',
  primary: '#1D4ED8',
  onPrimary: '#FFFFFF',
  accent: '#B45309',
  onAccent: '#FFFFFF',
  error: '#B91C1C',
  success: '#15803D',
  warningText: '#92400E',
  warningBg: '#FEF3C7',
  borderControl: '#6B7C93',
  disabledText: '#475569',
  disabledBg: '#CBD5E1',
};

export const darkColors: ColorTokens = {
  background: '#0B1220',
  surface: '#111A2E',
  surfaceAlt: '#18233C',
  divider: '#2A3856',
  textPrimary: '#E2E8F0',
  textSecondary: '#B6C2D2',
  textMuted: '#94A3B8',
  primary: '#7DB1FF',
  onPrimary: '#0B1220',
  accent: '#FBBF24',
  onAccent: '#0B1220',
  error: '#FCA5A5',
  success: '#86EFAC',
  warningText: '#FCD34D',
  warningBg: '#3B2A05',
  borderControl: '#7A8CA5',
  disabledText: '#CBD5E1',
  disabledBg: '#1E293B',
};

/** Alto contraste: 7:1 em texto e estados; bordas de 2 dp (ver `sizes.borderHighContrast`). */
export const highContrastColors: ColorTokens = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#FFFFFF',
  divider: '#000000',
  textPrimary: '#000000',
  textSecondary: '#000000',
  textMuted: '#1F2937',
  primary: '#0A2A8F',
  onPrimary: '#FFFFFF',
  accent: '#7A3300',
  onAccent: '#FFFFFF',
  error: '#8A0000',
  success: '#005A1E',
  warningText: '#5C2E00',
  warningBg: '#FFF4CC',
  borderControl: '#000000',
  disabledText: '#1F2937',
  disabledBg: '#D4D4D8',
};

export const palettes: Record<ThemeName, ColorTokens> = {
  light: lightColors,
  dark: darkColors,
  highContrast: highContrastColors,
};

export const sizes = {
  minTouch: 48,
  field: 56,
  radius: 14,
  contentMaxWidth: 640,
  borderHighContrast: 2,
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const typography = {
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 16, fontWeight: '400' },
  caption: { fontSize: 14, fontWeight: '400' },
} as const;
