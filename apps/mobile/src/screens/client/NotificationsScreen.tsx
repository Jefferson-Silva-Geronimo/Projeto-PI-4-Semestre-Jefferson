import { Pressable, Text, View } from 'react-native';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useMarkNotificationRead, useNotifications } from '../../hooks/useInbox';
import { useTheme } from '../../theme/ThemeContext';
import { formatDateTime } from '../../utils/format';

/** Caixa de entrada: título e texto completo; "não lida" é dito em texto, não só por cor. */
export function NotificationsScreen() {
  const { colors, sizes } = useTheme();
  const inbox = useNotifications();
  const markRead = useMarkNotificationRead();

  return (
    <Screen>
      <ScreenTitle>Notificações</ScreenTitle>
      <ListState
        loading={inbox.isLoading}
        error={inbox.error}
        isEmpty={(inbox.data?.data.length ?? 0) === 0}
        emptyTitle="Nenhuma notificação"
        onRetry={() => inbox.refetch()}
      >
        {inbox.data?.data.map((item) => {
          const unread = !item.readAt;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${unread ? 'Não lida. ' : ''}${item.title}. ${item.body}`}
              accessibilityHint={unread ? 'Toque para marcar como lida' : undefined}
              onPress={() => unread && markRead.mutate(item.id)}
              style={{
                minHeight: sizes.minTouch,
                padding: 16,
                gap: 4,
                borderRadius: 12,
                borderWidth: unread ? 2 : 1,
                borderColor: unread ? colors.primary : colors.borderControl,
                backgroundColor: colors.surface,
              }}
            >
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {unread ? (
                  <Text style={{ color: colors.primary, fontSize: 14, fontWeight: '700' }}>
                    Não lida
                  </Text>
                ) : null}
                <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                  {formatDateTime(item.createdAt)}
                </Text>
              </View>
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
                {item.title}
              </Text>
              <Text style={{ color: colors.textPrimary, fontSize: 16 }}>{item.body}</Text>
            </Pressable>
          );
        })}
      </ListState>
    </Screen>
  );
}
