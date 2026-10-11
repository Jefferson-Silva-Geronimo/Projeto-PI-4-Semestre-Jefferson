import { contrastRatio } from './contrast';
import { palettes, type ColorTokens, type ThemeName } from './tokens';

type Pair = [fg: keyof ColorTokens, bg: keyof ColorTokens];

// A11Y-05: texto 4,5:1; bordas/ícones 3:1; alto contraste 7:1 para texto.
const textPairs: Pair[] = [
  ['textPrimary', 'background'],
  ['textPrimary', 'surface'],
  ['textPrimary', 'surfaceAlt'],
  ['textSecondary', 'surfaceAlt'],
  ['primary', 'surfaceAlt'],
  ['textSecondary', 'surface'],
  ['textMuted', 'surface'],
  ['textMuted', 'background'],
  ['primary', 'background'],
  ['onPrimary', 'primary'],
  ['onAccent', 'accent'],
  ['error', 'surface'],
  ['success', 'surface'],
  ['warningText', 'warningBg'],
  ['disabledText', 'disabledBg'],
];

const nonTextPairs: Pair[] = [
  ['borderControl', 'surface'],
  ['borderControl', 'background'],
];

describe.each(Object.keys(palettes) as ThemeName[])('contraste do tema %s', (theme) => {
  const colors = palettes[theme];
  const minText = theme === 'highContrast' ? 7 : 4.5;

  it.each(textPairs)('texto %s sobre %s', (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(minText);
  });

  it.each(nonTextPairs)('borda %s sobre %s', (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(3);
  });
});
