import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../theme/ThemeContext';
import { TAB_BAR_MIN_ITEM_HEIGHT, useTabOptions } from './screenOptions';

function wrapperWith(bottom: number) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 360, height: 800 },
          insets: { top: 0, left: 0, right: 0, bottom },
        }}
      >
        <ThemeProvider>{children}</ThemeProvider>
      </SafeAreaProvider>
    );
  };
}

describe('useTabOptions', () => {
  it.each([0, 24, 34])('deixa pelo menos 48 dp úteis por item (inset inferior %i)', (bottom) => {
    const { result } = renderHook(() => useTabOptions(), { wrapper: wrapperWith(bottom) });
    const style = result.current.tabBarStyle as {
      height: number;
      paddingTop: number;
      paddingBottom: number;
      borderTopWidth: number;
    };
    const usable = style.height - style.paddingTop - style.paddingBottom - style.borderTopWidth;
    expect(usable).toBeGreaterThanOrEqual(TAB_BAR_MIN_ITEM_HEIGHT);
    expect(result.current.tabBarItemStyle).toMatchObject({ minHeight: TAB_BAR_MIN_ITEM_HEIGHT });
  });
});
