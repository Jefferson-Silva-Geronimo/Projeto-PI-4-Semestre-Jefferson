import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export interface TimelineStep {
  key: string;
  label: string;
  /** Texto complementar, ex.: data e hora da etapa. */
  detail?: string;
}

interface StatusTimelineProps {
  steps: TimelineStep[];
  /** Índice da etapa atual; etapas anteriores estão concluídas. */
  currentIndex: number;
  /** Fluxo encerrado sem concluir (cancelado). */
  cancelled?: boolean;
}

/**
 * Linha do tempo em lista: cada etapa diz "concluída", "etapa atual" ou "pendente" em texto,
 * além do ícone e da cor (A11Y-06). Funciona para agendamento, OS e pedido.
 */
export function StatusTimeline({ steps, currentIndex, cancelled = false }: StatusTimelineProps) {
  const { colors } = useTheme();

  return (
    <View accessibilityRole="list" style={{ gap: 12 }}>
      {steps.map((step, index) => {
        const done = index < currentIndex || (index === currentIndex && index === steps.length - 1);
        const current = index === currentIndex && !done;
        const stopped = cancelled && current;
        const state = stopped
          ? 'interrompida'
          : done
            ? 'concluída'
            : current
              ? 'etapa atual'
              : 'pendente';
        const icon = stopped ? '✕' : done ? '✓' : current ? '●' : '○';
        const color = stopped
          ? colors.error
          : done
            ? colors.success
            : current
              ? colors.primary
              : colors.textMuted;

        return (
          <View
            key={step.key}
            role="listitem"
            accessible
            accessibilityLabel={`${step.label}, ${state}${step.detail ? `, ${step.detail}` : ''}`}
            style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}
          >
            <Text
              importantForAccessibility="no"
              style={{ color, fontSize: 20, width: 24, textAlign: 'center' }}
            >
              {icon}
            </Text>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: current || done ? colors.textPrimary : colors.textMuted,
                  fontSize: 16,
                  fontWeight: current ? '700' : '400',
                }}
              >
                {step.label}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                {state}
                {step.detail ? ` · ${step.detail}` : ''}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
