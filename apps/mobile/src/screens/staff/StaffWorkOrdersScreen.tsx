import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { Card } from '../../components/Card';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useStaffWorkOrders } from '../../hooks/useStaff';
import { STAFF_WORK_ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency } from '../../utils/format';
import { maskPlate } from '../../utils/plate';

const ALL = 'ALL';
const OPTIONS = [
  { value: ALL, label: 'Todas' },
  ...(['OPEN', 'AWAITING_APPROVAL', 'IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED'] as const).map(
    (status) => ({ value: status, label: STAFF_WORK_ORDER_STATUS_LABEL[status] }),
  ),
];

export function StaffWorkOrdersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StaffStackParamList>>();
  const { colors } = useTheme();
  const [status, setStatus] = useState<string>(ALL);
  const orders = useStaffWorkOrders({ status: status === ALL ? undefined : status });

  return (
    <Screen>
      <ScreenTitle>Ordens de serviço</ScreenTitle>
      <ChoiceChips
        groupLabel="Situação"
        scroll
        options={OPTIONS}
        value={status}
        onChange={setStatus}
      />
      <ListState
        loading={orders.isLoading}
        error={orders.error}
        isEmpty={(orders.data?.length ?? 0) === 0}
        emptyTitle="Nenhuma ordem de serviço"
        onRetry={() => orders.refetch()}
      >
        {orders.data?.map((order) => (
          <Card
            key={order.id}
            highlight={order.status === 'AWAITING_APPROVAL'}
            onPress={() => navigation.navigate('StaffWorkOrder', { id: order.id })}
            accessibilityLabel={`Ordem ${order.number}, ${order.customer.name}, ${order.vehicle.make} ${order.vehicle.model}, ${STAFF_WORK_ORDER_STATUS_LABEL[order.status]}`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              Ordem {order.number} · {order.customer.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {order.vehicle.make} {order.vehicle.model} · {maskPlate(order.vehicle.plate)}
            </Text>
            <Text style={{ color: colors.textPrimary, fontSize: 14 }}>
              {STAFF_WORK_ORDER_STATUS_LABEL[order.status]} · {formatCurrency(order.totalInCents)}
              {order.technician ? ` · ${order.technician.name}` : ''}
            </Text>
          </Card>
        ))}
      </ListState>
    </Screen>
  );
}
