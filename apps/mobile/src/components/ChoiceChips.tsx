import { Pressable, ScrollView, Text, View } from 'react-native';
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
  /**
   * Linha única com rolagem horizontal, para listas longas (categorias): economiza altura sem
   * esconder opções do teclado ou do leitor de tela.
   */
  scroll?: boolean;
}

/** Seleção única: `radiogroup` com `radio` e estado `checked` (A11Y-02/06). */
export function ChoiceChips<T extends string>({
  groupLabel,
  options,
  value,
  onChange,
  scroll = false,
}: ChoiceChipsProps<T>) {
  const { colors, sizes, borderWidth } = useTheme();

  const chips = options.map((option) => {
    const selected = option.value === value;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        aria-checked={selected}
        accessibilityLabel={
          option.description ? `${option.label}, ${option.description}` : option.label
        }
        onPress={() => onChange(option.value)}
        style={{
          minHeight: sizes.minTouch,
          minWidth: sizes.minTouch,
          paddingHorizontal: 16,
          paddingVertical: 8,
          borderRadius: 999,
          borderWidth: Math.max(borderWidth, selected ? 2 : 1),
          borderColor: selected ? colors.primary : colors.borderControl,
          backgroundColor: selected ? colors.primary : colors.surface,
          justifyContent: 'center',
        }}
      >
        <Text
          style={{
            color: selected ? colors.onPrimary : colors.textPrimary,
            fontSize: 15,
            fontWeight: selected ? '700' : '500',
          }}
        >
          {selected ? `✓ ${option.label}` : option.label}
        </Text>
        {option.description ? (
          <Text
            style={{
              color: selected ? colors.onPrimary : colors.textSecondary,
              fontSize: 13,
            }}
          >
            {option.description}
          </Text>
        ) : null}
      </Pressable>
    );
  });

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={groupLabel} style={{ gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.textSecondary, fontSize: 14, fontWeight: '700', letterSpacing: 0.3 }}
      >
        {groupLabel}
      </Text>
      {scroll ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingRight: 8 }}
        >
          {chips}
        </ScrollView>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips}</View>
      )}
    </View>
  );
}
