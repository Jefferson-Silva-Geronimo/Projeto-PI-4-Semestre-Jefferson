import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { StatusBadge, type StatusKey } from '../../components/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useAppointments } from '../../hooks/useAppointments';
import { useReminders } from '../../hooks/useInbox';
import { useWorkOrders } from '../../hooks/useWorkOrders';
import { WORK_ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatDateTime } from '../../utils/format';

/** Início: o que importa agora (OS ativa, próximo horário, lembretes) e atalhos. */
export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList>>();
  const { user } = useAuth();
  const { colors, sizes } = useTheme();
  const appointments = useAppointments('upcoming');
  const workOrders = useWorkOrders();
  const reminders = useReminders();

  const next = appointments.data?.find(
    (item) => item.status === 'SCHEDULED' || item.status === 'CONFIRMED',
  );
  const active = workOrders.data?.find(
    (wo) => wo.status !== 'DELIVERED' && wo.status !== 'CANCELLED',
  );
  const needsApproval = active?.items.some((item) => item.approvalStatus === 'PENDING') ?? false;
  const reminderCount = reminders.data?.length ?? 0;

  const card = {
    minHeight: sizes.minTouch,
    padding: 16,
    gap: 4,
    borderRadius: sizes.radius,
    borderWidth: needsApproval ? 2 : 1,
    borderColor: colors.borderControl,
    backgroundColor: colors.surface,
  } as const;

  return (
    <Screen>
      <ScreenTitle>{`Olá, ${user?.name.split(' ')[0] ?? ''}`}</ScreenTitle>

      {active ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Seu veículo, ${active.vehicle.make} ${active.vehicle.model}: ${WORK_ORDER_STATUS_LABEL[active.status]}${
            needsApproval ? '. Há um item aguardando sua aprovação' : ''
          }`}
          onPress={() => navigation.navigate('WorkOrderDetail', { id: active.id })}
          style={{
            ...card,
            borderColor: needsApproval ? colors.warningText : colors.borderControl,
          }}
        >
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>Em atendimento</Text>
          <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700' }}>
            {active.vehicle.make} {active.vehicle.model}
          </Text>
          <Text style={{ color: colors.textPrimary, fontSize: 16 }}>
            {WORK_ORDER_STATUS_LABEL[active.status]}
          </Text>
          {needsApproval ? (
            <Text style={{ color: colors.warningText, fontSize: 16, fontWeight: '700' }}>
              Há um item aguardando sua aprovação
            </Text>
          ) : null}
        </Pressable>
      ) : null}

      {next ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Próximo agendamento, ${next.items.map((i) => i.serviceName).join(', ')}, ${formatDateTime(next.startsAt)}`}
          onPress={() => navigation.navigate('AppointmentDetail', { id: next.id })}
          style={card}
        >
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>Próximo agendamento</Text>
          <StatusBadge status={next.status as StatusKey} />
          <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
            {next.items.map((i) => i.serviceName).join(', ')}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
            {formatDateTime(next.startsAt)}
          </Text>
        </Pressable>
      ) : (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          Você não tem agendamentos futuros.
        </Text>
      )}

      {reminderCount > 0 ? (
        <AppButton
          title={`Lembretes de manutenção: ${reminderCount}`}
          variant="secondary"
          onPress={() => navigation.navigate('Reminders')}
        />
      ) : null}

      <View style={{ gap: 12 }}>
        <AppButton title="Agendar serviço" onPress={() => navigation.navigate('Booking', {})} />
        <AppButton
          title="Meus veículos"
          variant="secondary"
          onPress={() => navigation.navigate('Vehicles')}
        />
      </View>
    </Screen>
  );
}
