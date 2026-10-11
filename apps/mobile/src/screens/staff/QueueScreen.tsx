import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { Card } from '../../components/Card';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useQueue } from '../../hooks/useStaff';
import { STAFF_WORK_ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatTime } from '../../utils/format';
import { maskPlate } from '../../utils/plate';

/** Fila do pátio em ordem de chegada, com previsão de início quando há espera. */
export function QueueScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StaffStackParamList>>();
  const { colors } = useTheme();
  const queue = useQueue();

  return (
    <Screen>
      <ScreenTitle>Fila de atendimento</ScreenTitle>
      <AppButton
        title="Atender sem hora marcada"
        onPress={() => navigation.navigate('WalkIn', {})}
      />
      <ListState
        loading={queue.isLoading}
        error={queue.error}
        isEmpty={(queue.data?.length ?? 0) === 0}
        emptyTitle="Fila vazia"
        emptyDescription="Nenhum veículo em atendimento agora."
        onRetry={() => queue.refetch()}
      >
        {queue.data?.map((item, index) => (
          <Card
            key={item.id}
            onPress={() => navigation.navigate('StaffWorkOrder', { id: item.id })}
            accessibilityLabel={`Posição ${index + 1}, ${item.customer.name}, ${item.vehicle.make} ${item.vehicle.model}, ${STAFF_WORK_ORDER_STATUS_LABEL[item.status]}`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              {index + 1}º · {item.customer.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {item.vehicle.make} {item.vehicle.model} · {maskPlate(item.vehicle.plate)}
            </Text>
            <Text style={{ color: colors.textPrimary, fontSize: 14 }}>
              {STAFF_WORK_ORDER_STATUS_LABEL[item.status]}
              {item.estimatedStartAt ? ` · previsão ${formatTime(item.estimatedStartAt)}` : ''}
            </Text>
          </Card>
        ))}
      </ListState>
    </Screen>
  );
}
