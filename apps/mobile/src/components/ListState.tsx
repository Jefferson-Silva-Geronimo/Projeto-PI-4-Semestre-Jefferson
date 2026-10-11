import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { ptBR } from '../i18n/pt-BR';
import { useTheme } from '../theme/ThemeContext';
import { AppButton } from './AppButton';
import { LoadingIndicator } from './LoadingIndicator';

export function EmptyState({ title, description }: { title: string; description?: string }) {
  const { colors } = useTheme();
  return (
    <View accessible style={{ gap: 4, paddingVertical: 24 }}>
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>{title}</Text>
      {description ? (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>{description}</Text>
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 12, paddingVertical: 24 }}>
      <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 16 }}>
        {message}
      </Text>
      {onRetry ? (
        <AppButton title={ptBR.common.retry} variant="secondary" onPress={onRetry} />
      ) : null}
    </View>
  );
}

interface ListStateProps {
  loading: boolean;
  error?: { message: string } | null;
  isEmpty: boolean;
  emptyTitle: string;
  emptyDescription?: string;
  onRetry?: () => void;
  children: ReactNode;
}

/** Carregando → erro (com tentar novamente) → vazio → conteúdo. */
export function ListState({
  loading,
  error,
  isEmpty,
  emptyTitle,
  emptyDescription,
  onRetry,
  children,
}: ListStateProps) {
  if (loading) return <LoadingIndicator />;
  if (error) return <ErrorState message={error.message} onRetry={onRetry} />;
  if (isEmpty) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return <>{children}</>;
}
