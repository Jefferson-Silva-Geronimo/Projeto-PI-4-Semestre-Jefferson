import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { Card } from '../../components/Card';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useStaffOrders } from '../../hooks/useStaff';
import { ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency, formatDateTime } from '../../utils/format';

const ALL = 'ALL';
const OPTIONS = [
  { value: ALL, label: 'Todos' },
  ...(['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'CANCELLED'] as const).map(
    (s) => ({
      value: s,
      label: ORDER_STATUS_LABEL[s],
    }),
  ),
];

export function StaffOrdersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StaffStackParamList>>();
  const { colors } = useTheme();
  const [status, setStatus] = useState<string>('CONFIRMED');
  const orders = useStaffOrders(status === ALL ? undefined : status);

  return (
    <Screen>
      <ScreenTitle>Pedidos da loja</ScreenTitle>
      <ChoiceChips groupLabel="Situação" options={OPTIONS} value={status} onChange={setStatus} />
      <ListState
        loading={orders.isLoading}
        error={orders.error}
        isEmpty={(orders.data?.length ?? 0) === 0}
        emptyTitle="Nenhum pedido"
        onRetry={() => orders.refetch()}
      >
        {orders.data?.map((order) => (
          <Card
            key={order.id}
            onPress={() => navigation.navigate('StaffOrderDetail', { id: order.id })}
            accessibilityLabel={`Pedido de ${order.customer.name}, ${ORDER_STATUS_LABEL[order.status]}, ${formatCurrency(order.totalInCents)}`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
              {order.customer.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {ORDER_STATUS_LABEL[order.status]} · {formatCurrency(order.totalInCents)} ·{' '}
              {formatDateTime(order.createdAt)}
            </Text>
          </Card>
        ))}
      </ListState>
    </Screen>
  );
}
