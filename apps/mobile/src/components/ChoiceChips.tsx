import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export interface ChoiceOption<T extends string> {
  value: T;
  /** Texto visível (também é o início do nome acessível). */
  label: string;
  /** Contexto lido depois do texto visível. */
  description?: string;
}

interface ChoiceChipsProps<T extends string> {
  groupLabel: string;
  options: ChoiceOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
}

/** Seleção única: `radiogroup` com `radio` e estado `checked` (A11Y-02/06). */
export function ChoiceChips<T extends string>({
  groupLabel,
  options,
  value,
  onChange,
}: ChoiceChipsProps<T>) {
  const { colors, sizes, borderWidth } = useTheme();

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={groupLabel} style={{ gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}
      >
        {groupLabel}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={
                option.description ? `${option.label}, ${option.description}` : option.label
              }
              onPress={() => onChange(option.value)}
              style={{
                minHeight: sizes.minTouch,
                minWidth: sizes.minTouch,
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: sizes.radius,
                borderWidth: Math.max(borderWidth, selected ? 2 : 1),
                borderColor: selected ? colors.primary : colors.borderControl,
                backgroundColor: selected ? colors.primary : colors.surface,
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  color: selected ? colors.onPrimary : colors.textPrimary,
                  fontSize: 16,
                  fontWeight: selected ? '700' : '400',
                }}
              >
                {selected ? `✓ ${option.label}` : option.label}
              </Text>
              {option.description ? (
                <Text
                  style={{
                    color: selected ? colors.onPrimary : colors.textSecondary,
                    fontSize: 14,
                  }}
                >
                  {option.description}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
