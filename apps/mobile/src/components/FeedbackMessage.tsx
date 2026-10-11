import { useEffect } from 'react';
import { AccessibilityInfo, Platform, Text } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface FeedbackMessageProps {
  message?: string;
  kind?: 'error' | 'success' | 'info';
}

/**
 * Anuncia a mensagem uma única vez: live region no Android e
 * `announceForAccessibility` no iOS, nunca os dois (A11Y-08).
 */
export function FeedbackMessage({ message, kind = 'error' }: FeedbackMessageProps) {
  const { colors } = useTheme();

  useEffect(() => {
    if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  if (!message) return null;

  const color =
    kind === 'error' ? colors.error : kind === 'success' ? colors.success : colors.textSecondary;

  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion={Platform.OS === 'android' ? 'polite' : 'none'}
      style={{ color, fontSize: 16 }}
    >
      {message}
    </Text>
  );
}
