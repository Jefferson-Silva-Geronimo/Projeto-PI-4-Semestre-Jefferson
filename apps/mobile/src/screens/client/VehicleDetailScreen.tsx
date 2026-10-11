import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useVehicleHistory } from '../../hooks/useVehicles';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency, formatDate } from '../../utils/format';

/** RF-VEI-06: histórico do veículo — OS, itens e garantias vigentes. */
export function VehicleDetailScreen({
  navigation,
  route,
}: NativeStackScreenProps<ClientStackParamList, 'VehicleDetail'>) {
  const { id } = route.params;
  const history = useVehicleHistory(id);
  const { colors } = useTheme();

  return (
    <Screen>
      <ScreenTitle>Histórico do veículo</ScreenTitle>
      <AppButton
        title="Editar veículo"
        variant="secondary"
        onPress={() => navigation.navigate('VehicleForm', { id })}
      />
      <ListState
        loading={history.isLoading}
        error={history.error}
        isEmpty={(history.data?.workOrders.length ?? 0) === 0}
        emptyTitle="Sem serviços realizados"
        emptyDescription="Os serviços feitos neste veículo aparecem aqui."
        onRetry={() => history.refetch()}
      >
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          Garantias vigentes: {history.data?.activeWarranties ?? 0}
        </Text>
        {history.data?.workOrders.map((workOrder) => (
          <View
            key={workOrder.id}
            accessible
            accessibilityLabel={`Ordem ${workOrder.number}, ${
              workOrder.deliveredAt
                ? `entregue em ${formatDate(workOrder.deliveredAt)}`
                : workOrder.status
            }, total ${formatCurrency(workOrder.totalInCents)}`}
            style={{
              gap: 4,
              padding: 16,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.borderControl,
            }}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              Ordem {workOrder.number}
            </Text>
            {workOrder.items.map((item, index) => (
              <Text key={index} style={{ color: colors.textSecondary, fontSize: 14 }}>
                {item.quantity > 1 ? `${item.quantity}× ` : ''}
                {item.description}
              </Text>
            ))}
            {workOrder.warrantyUntil ? (
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                Garantia até {formatDate(workOrder.warrantyUntil)}
              </Text>
            ) : null}
          </View>
        ))}
      </ListState>
    </Screen>
  );
}
