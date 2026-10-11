import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { Card } from '../../components/Card';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useStaffWorkOrders } from '../../hooks/useStaff';
import { STAFF_WORK_ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { maskPlate } from '../../utils/plate';

/** Técnico: somente as OS atribuídas a ele que ainda estão em aberto. */
export function TasksScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StaffStackParamList>>();
  const { colors } = useTheme();
  const orders = useStaffWorkOrders();
  const open = (orders.data ?? []).filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status));

  return (
    <Screen>
      <ScreenTitle>Minhas tarefas</ScreenTitle>
      <ListState
        loading={orders.isLoading}
        error={orders.error}
        isEmpty={open.length === 0}
        emptyTitle="Nenhuma tarefa atribuída"
        emptyDescription="Quando a recepção atribuir uma ordem de serviço a você, ela aparece aqui."
        onRetry={() => orders.refetch()}
      >
        {open.map((order) => (
          <Card
            key={order.id}
            highlight={order.status === 'AWAITING_APPROVAL'}
            onPress={() => navigation.navigate('StaffWorkOrder', { id: order.id })}
            accessibilityLabel={`Ordem ${order.number}, ${order.vehicle.make} ${order.vehicle.model}, ${STAFF_WORK_ORDER_STATUS_LABEL[order.status]}`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              Ordem {order.number} · {order.vehicle.make} {order.vehicle.model}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {maskPlate(order.vehicle.plate)} · {STAFF_WORK_ORDER_STATUS_LABEL[order.status]}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {order.items
                .filter((i) => i.kind === 'SERVICE')
                .map((i) => i.description)
                .join(', ')}
            </Text>
          </Card>
        ))}
      </ListState>
    </Screen>
  );
}
