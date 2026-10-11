import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface MenuItemProps {
  title: string;
  description?: string;
  onPress: () => void;
  /** Ação destrutiva (ex.: sair), com cor de erro e texto. */
  destructive?: boolean;
  /** Preenchido pelo `MenuGroup`. */
  divider?: boolean;
}

/** Linha de menu (papel `link`): rótulo, descrição opcional e seta decorativa oculta ao leitor. */
export function MenuItem({ title, description, onPress, destructive, divider }: MenuItemProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={description ? `${title}, ${description}` : title}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderTopWidth: divider ? 1 : 0,
        borderTopColor: colors.divider,
        backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
      })}
    >
      <View style={{ flex: 1 }}>
        <Text
          style={{
            color: destructive ? colors.error : colors.textPrimary,
            fontSize: 16,
            fontWeight: '600',
          }}
        >
          {title}
        </Text>
        {description ? (
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>{description}</Text>
        ) : null}
      </View>
      <Text
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={{ color: colors.textMuted, fontSize: 22 }}
      >
        ›
      </Text>
    </Pressable>
  );
}

/** Agrupa linhas de menu em um bloco com cantos arredondados e divisores. */
export function MenuGroup({ children }: { children: ReactNode }) {
  const { colors, sizes, borderWidth } = useTheme();
  const items = Children.toArray(children).filter(isValidElement) as ReactElement<MenuItemProps>[];

  return (
    <View
      style={{
        borderRadius: sizes.radius,
        borderWidth: Math.max(borderWidth, 1),
        borderColor: colors.divider,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}
    >
      {items.map((item, index) => cloneElement(item, { divider: index > 0 }))}
    </View>
  );
}
