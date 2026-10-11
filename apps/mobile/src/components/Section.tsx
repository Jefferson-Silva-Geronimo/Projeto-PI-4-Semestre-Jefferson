import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/** Seção com título (`header`) e espaçamento padrão. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Par rótulo/valor lido de uma vez ("Cliente, Maria"). */
export function InfoRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}
    >
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>{label}:</Text>
      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}
