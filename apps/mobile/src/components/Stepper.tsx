import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface StepperProps {
  steps: string[];
  /** Índice base 0 da etapa atual. */
  current: number;
}

/**
 * Indicador "Passo 2 de 5: Serviços" como título e anúncio ao mudar de passo (A11Y-16).
 */
export function Stepper({ steps, current }: StepperProps) {
  const { colors } = useTheme();
  const text = `Passo ${current + 1} de ${steps.length}: ${steps[current] ?? ''}`;
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);

  return (
    <View style={{ gap: 4 }}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700' }}
      >
        {text}
      </Text>
      <View
        importantForAccessibility="no-hide-descendants"
        style={{ flexDirection: 'row', gap: 4 }}
      >
        {steps.map((step, index) => (
          <View
            key={step}
            style={{
              flex: 1,
              height: 6,
              borderRadius: 3,
              backgroundColor: index <= current ? colors.primary : colors.disabledBg,
            }}
          />
        ))}
      </View>
    </View>
  );
}
