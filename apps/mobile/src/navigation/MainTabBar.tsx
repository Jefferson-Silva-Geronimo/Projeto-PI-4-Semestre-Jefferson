import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { View } from 'react-native';

/** Barra de abas dentro de uma landmark `navigation` (leitores de tela listam as regiões). */
export function MainTabBar(props: BottomTabBarProps) {
  return (
    <View role="navigation" aria-label="Menu principal">
      <BottomTabBar {...props} />
    </View>
  );
}
