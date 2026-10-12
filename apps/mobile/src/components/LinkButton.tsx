import { Pressable, Text } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/** Ação textual de navegação (papel `link`), com alvo mínimo de 48 dp. */
export function LinkButton({
  title,
  onPress,
  centered = false,
}: {
  title: string;
  onPress: () => void;
  centered?: boolean;
}) {
  const { colors, sizes } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={{
        minHeight: sizes.minTouch,
        justifyContent: 'center',
        alignSelf: centered ? 'center' : 'flex-start',
      }}
    >
      <Text style={{ color: colors.primary, fontSize: 16, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}
