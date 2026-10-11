import { Platform, Pressable, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { formatDateLong, formatTime } from '../utils/format';

interface TimeSlotPickerProps {
  /** Instantes ISO livres. */
  slots: string[];
  value: string | null;
  onChange: (slot: string) => void;
  /** Texto exibido quando não há horários (anunciado em live region). */
  emptyMessage?: string;
}

/**
 * Seleção de horário: cada opção mostra "09:30" e é lida por completo
 * ("09:30, segunda-feira, 12 de outubro"). Sem horários, o aviso é uma live region.
 */
export function TimeSlotPicker({
  slots,
  value,
  onChange,
  emptyMessage = 'Não há horários livres neste dia. Escolha outra data.',
}: TimeSlotPickerProps) {
  const { colors, sizes, borderWidth } = useTheme();

  if (slots.length === 0) {
    return (
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion={Platform.OS === 'android' ? 'polite' : 'none'}
        style={{ color: colors.textSecondary, fontSize: 16 }}
      >
        {emptyMessage}
      </Text>
    );
  }

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Horários disponíveis"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
    >
      {slots.map((slot) => {
        const selected = slot === value;
        return (
          <Pressable
            key={slot}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            accessibilityLabel={`${formatTime(slot)}, ${formatDateLong(slot)}`}
            onPress={() => onChange(slot)}
            style={{
              minHeight: sizes.minTouch,
              minWidth: 72,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: sizes.radius,
              borderWidth: Math.max(borderWidth, selected ? 2 : 1),
              borderColor: selected ? colors.primary : colors.borderControl,
              backgroundColor: selected ? colors.primary : colors.surface,
            }}
          >
            <Text
              style={{
                color: selected ? colors.onPrimary : colors.textPrimary,
                fontSize: 16,
                fontWeight: selected ? '700' : '400',
              }}
            >
              {formatTime(slot)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
