import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { StatusBadge, type StatusKey } from '../../components/StatusBadge';
import { useActivity, type ActivityTab } from '../../hooks/useActivity';
import { ORDER_STATUS_LABEL, WORK_ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { ClientStackParamList, ClientTabParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency, formatDateTime } from '../../utils/format';

const TABS: { value: ActivityTab; label: string }[] = [
  { value: 'appointments', label: 'Agendamentos' },
  { value: 'workOrders', label: 'Ordens de serviço' },
  { value: 'orders', label: 'Pedidos' },
];

export function ActivityScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList>>();
  const { colors, sizes } = useTheme();
  const route = useRoute<RouteProp<ClientTabParamList, 'Activity'>>();
  const [tab, setTab] = useState<ActivityTab>(route.params?.tab ?? 'appointments');
  // Voltar da loja com outro destino (ex.: Pedidos) troca a aba mesmo com a tela já montada.
  useEffect(() => {
    if (route.params?.tab) setTab(route.params.tab);
  }, [route.params?.tab]);
  const activity = useActivity();

  const card = {
    minHeight: sizes.minTouch,
    padding: 16,
    gap: 4,
    borderRadius: sizes.radius,
    borderWidth: 1,
    borderColor: colors.borderControl,
    backgroundColor: colors.surface,
  } as const;

  return (
    <Screen>
      <ScreenTitle>Atividades</ScreenTitle>
      <ChoiceChips groupLabel="Mostrar" options={TABS} value={tab} onChange={setTab} />

      {tab === 'appointments' ? (
        <ListState
          loading={activity.appointments.isLoading}
          error={activity.appointments.error}
          isEmpty={(activity.appointments.data?.length ?? 0) === 0}
          emptyTitle="Nenhum agendamento"
          emptyDescription="Agende um serviço na aba Serviços."
          onRetry={() => activity.appointments.refetch()}
        >
          {activity.appointments.data?.map((appointment) => (
            <Pressable
              key={appointment.id}
              accessibilityRole="button"
              accessibilityLabel={`${appointment.items.map((i) => i.serviceName).join(', ')}, ${formatDateTime(appointment.startsAt)}`}
              onPress={() => navigation.navigate('AppointmentDetail', { id: appointment.id })}
              style={card}
            >
              <StatusBadge status={appointment.status as StatusKey} />
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                {appointment.items.map((i) => i.serviceName).join(', ')}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                {formatDateTime(appointment.startsAt)}
              </Text>
            </Pressable>
          ))}
        </ListState>
      ) : null}

      {tab === 'workOrders' ? (
        <ListState
          loading={activity.workOrders.isLoading}
          error={activity.workOrders.error}
          isEmpty={(activity.workOrders.data?.length ?? 0) === 0}
          emptyTitle="Nenhuma ordem de serviço"
          emptyDescription="Quando seu veículo for recebido, o acompanhamento aparece aqui."
          onRetry={() => activity.workOrders.refetch()}
        >
          {activity.workOrders.data?.map((workOrder) => (
            <Pressable
              key={workOrder.id}
              accessibilityRole="button"
              accessibilityLabel={`Ordem ${workOrder.number}, ${workOrder.vehicle.make} ${workOrder.vehicle.model}, ${WORK_ORDER_STATUS_LABEL[workOrder.status]}`}
              onPress={() => navigation.navigate('WorkOrderDetail', { id: workOrder.id })}
              style={card}
            >
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                Ordem {workOrder.number} · {workOrder.vehicle.make} {workOrder.vehicle.model}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                {WORK_ORDER_STATUS_LABEL[workOrder.status]} ·{' '}
                {formatCurrency(workOrder.totalInCents)}
              </Text>
            </Pressable>
          ))}
        </ListState>
      ) : null}

      {tab === 'orders' ? (
        <ListState
          loading={activity.orders.isLoading}
          error={activity.orders.error}
          isEmpty={(activity.orders.data?.length ?? 0) === 0}
          emptyTitle="Nenhum pedido"
          emptyDescription="Compre produtos na aba Loja."
          onRetry={() => activity.orders.refetch()}
        >
          {activity.orders.data?.map((order) => (
            <Pressable
              key={order.id}
              accessibilityRole="button"
              accessibilityLabel={`Pedido de ${formatDateTime(order.createdAt)}, ${ORDER_STATUS_LABEL[order.status]}, ${formatCurrency(order.totalInCents)}`}
              onPress={() => navigation.navigate('OrderDetail', { id: order.id })}
              style={card}
            >
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                {order.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                {ORDER_STATUS_LABEL[order.status]} · {formatCurrency(order.totalInCents)}
              </Text>
            </Pressable>
          ))}
        </ListState>
      ) : null}
    </Screen>
  );
}
