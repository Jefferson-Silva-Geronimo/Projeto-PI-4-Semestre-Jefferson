import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useReminders, useUpdateReminder } from '../../hooks/useInbox';
import { useTheme } from '../../theme/ThemeContext';
import { formatDate } from '../../utils/format';
import { maskPlate } from '../../utils/plate';

export function RemindersScreen() {
  const { colors } = useTheme();
  const reminders = useReminders();
  const update = useUpdateReminder();

  return (
    <Screen>
      <ScreenTitle>Lembretes de manutenção</ScreenTitle>
      <ListState
        loading={reminders.isLoading}
        error={reminders.error}
        isEmpty={(reminders.data?.length ?? 0) === 0}
        emptyTitle="Nenhum lembrete"
        emptyDescription="Depois de um serviço com revisão periódica, o próximo prazo aparece aqui."
        onRetry={() => reminders.refetch()}
      >
        {reminders.data?.map((reminder) => (
          <View
            key={reminder.id}
            style={{
              gap: 4,
              padding: 16,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.borderControl,
              backgroundColor: colors.surface,
            }}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              {reminder.title}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {reminder.vehicle.make} {reminder.vehicle.model} · {maskPlate(reminder.vehicle.plate)}
            </Text>
            {reminder.dueDate ? (
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                Até {formatDate(reminder.dueDate)}
              </Text>
            ) : null}
            {reminder.dueKm ? (
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                Ou aos {reminder.dueKm.toLocaleString('pt-BR')} km
              </Text>
            ) : null}
            <AppButton
              title="Marcar como feito"
              variant="secondary"
              onPress={() => update.mutate({ id: reminder.id, status: 'DONE' })}
            />
            <AppButton
              title="Dispensar"
              variant="secondary"
              onPress={() => update.mutate({ id: reminder.id, status: 'DISMISSED' })}
            />
          </View>
        ))}
      </ListState>
    </Screen>
  );
}
