import { useEffect, useRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Platform, Text } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/**
 * Título de tela com `header`; move o foco do leitor ao entrar (A11Y-09). Na web não existe
 * `findNodeHandle`: o elemento recebe `tabIndex = -1` e `focus()` direto.
 */
export function ScreenTitle({
  children,
  align = 'left',
}: {
  children: string;
  align?: 'left' | 'center';
}) {
  const { colors } = useTheme();
  const ref = useRef<Text>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const element = ref.current;
      if (!element) return;
      try {
        if (Platform.OS === 'web') {
          (element as unknown as { focus?: () => void }).focus?.();
        } else {
          const node = findNodeHandle(element);
          if (node) AccessibilityInfo.setAccessibilityFocus(node);
        }
      } catch {
        // Foco é um reforço: nunca deve quebrar a tela.
      }
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Text
      ref={ref}
      accessibilityRole="header"
      // `tabIndex` permite o foco programático na web (ignorado no nativo).
      {...({ tabIndex: -1 } as object)}
      style={[
        {
          color: colors.textPrimary,
          fontSize: 28,
          lineHeight: 34,
          fontWeight: '800',
          letterSpacing: -0.3,
          textAlign: align,
        },
        Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
      ]}
    >
      {children}
    </Text>
  );
}
