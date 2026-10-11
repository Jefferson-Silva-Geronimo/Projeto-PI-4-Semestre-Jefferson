import { useEffect, useRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Text } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/** Título de tela com `header`; move o foco do leitor ao entrar (A11Y-09). */
export function ScreenTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  const ref = useRef<Text>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const node = ref.current ? findNodeHandle(ref.current) : null;
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Text
      ref={ref}
      accessibilityRole="header"
      style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '700' }}
    >
      {children}
    </Text>
  );
}
