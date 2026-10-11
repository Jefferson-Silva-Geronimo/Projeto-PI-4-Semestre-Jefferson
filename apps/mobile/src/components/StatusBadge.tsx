import { Text, View } from 'react-native';
import { ptBR } from '../i18n/pt-BR';
import { useTheme } from '../theme/ThemeContext';

export type StatusKey = keyof typeof ptBR.status;

// Ícone + texto: o estado nunca é transmitido só por cor (A11Y-06).
const ICONS: Record<StatusKey, string> = {
  SCHEDULED: '◷',
  CONFIRMED: '✓',
  CHECKED_IN: '➜',
  IN_PROGRESS: '⚙',
  AWAITING_APPROVAL: '!',
  READY: '✓',
  DELIVERED: '■',
  COMPLETED: '✓',
  CANCELLED: '✕',
  NO_SHOW: '⊘',
};

type Tone = 'neutral' | 'success' | 'warning' | 'error';

const TONES: Record<StatusKey, Tone> = {
  SCHEDULED: 'neutral',
  CONFIRMED: 'success',
  CHECKED_IN: 'neutral',
  IN_PROGRESS: 'neutral',
  AWAITING_APPROVAL: 'warning',
  READY: 'success',
  DELIVERED: 'success',
  COMPLETED: 'success',
  CANCELLED: 'error',
  NO_SHOW: 'error',
};

export function StatusBadge({ status }: { status: StatusKey }) {
  const { colors, borderWidth } = useTheme();
  const tone = TONES[status];
  const color =
    tone === 'success'
      ? colors.success
      : tone === 'error'
        ? colors.error
        : tone === 'warning'
          ? colors.warningText
          : colors.textSecondary;
  const label = ptBR.status[status];

  return (
    <View
      accessible
      accessibilityLabel={`Status: ${label}`}
      style={{
        flexDirection: 'row',
        alignSelf: 'flex-start',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth,
        borderColor: color,
        backgroundColor: tone === 'warning' ? colors.warningBg : colors.surface,
      }}
    >
      <Text importantForAccessibility="no" style={{ color, fontSize: 14 }}>
        {ICONS[status]}
      </Text>
      <Text style={{ color, fontSize: 14, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}
