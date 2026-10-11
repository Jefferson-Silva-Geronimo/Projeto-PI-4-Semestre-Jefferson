import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { PriceSummary } from '../../components/PriceSummary';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { StatusTimeline } from '../../components/StatusTimeline';
import { useCancelOrder, useOrder, useRetryPayment } from '../../hooks/useStore';
import { ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatDateTime, formatTime } from '../../utils/format';
import { Alert } from '../../utils/confirmDialog';

const FLOW = [
  { key: 'PENDING_PAYMENT', label: 'Aguardando pagamento' },
  { key: 'CONFIRMED', label: 'Pagamento confirmado' },
  { key: 'PREPARING', label: 'Em separação' },
  { key: 'READY_FOR_PICKUP', label: 'Pronto para retirada' },
  { key: 'COMPLETED', label: 'Concluído' },
];

export function OrderDetailScreen({
  route,
}: NativeStackScreenProps<ClientStackParamList, 'OrderDetail'>) {
  const { id } = route.params;
  const focused = useIsFocused();
  const order = useOrder(id, focused);
  const retry = useRetryPayment(id);
  const cancel = useCancelOrder(id);
  const { colors } = useTheme();

  if (order.isLoading) {
    return (
      <Screen>
        <LoadingIndicator />
      </Screen>
    );
  }
  if (order.error || !order.data) {
    return (
      <Screen>
        <ErrorState
          message={order.error?.message ?? 'Pedido não encontrado.'}
          onRetry={() => order.refetch()}
        />
      </Screen>
    );
  }

  const data = order.data;
  const closed = data.status === 'CANCELLED' || data.status === 'EXPIRED';
  const currentIndex = Math.max(
    FLOW.findIndex((step) => step.key === data.status),
    0,
  );

  function confirmCancel() {
    Alert.alert('Cancelar pedido', 'Os itens reservados voltam ao estoque. Deseja cancelar?', [
      { text: 'Manter', style: 'cancel' },
      { text: 'Cancelar pedido', style: 'destructive', onPress: () => cancel.mutate() },
    ]);
  }

  return (
    <Screen>
      <ScreenTitle>Pedido</ScreenTitle>
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
        {ORDER_STATUS_LABEL[data.status]}
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
        Feito em {formatDateTime(data.createdAt)}
      </Text>

      {data.status === 'PENDING_PAYMENT' && data.expiresAt ? (
        <Text accessibilityRole="alert" style={{ color: colors.warningText, fontSize: 16 }}>
          Pague até {formatTime(data.expiresAt)} para garantir os itens. Depois disso a reserva é
          liberada.
        </Text>
      ) : null}

      {!closed ? (
        <View style={{ gap: 8 }}>
          <StatusTimeline steps={FLOW} currentIndex={currentIndex} />
        </View>
      ) : (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          {data.status === 'EXPIRED'
            ? 'O prazo de pagamento terminou e os itens foram liberados.'
            : 'Este pedido foi cancelado.'}
        </Text>
      )}

      <PriceSummary
        lines={data.items.map((item) => ({
          key: item.id,
          label: `${item.quantity}× ${item.productName}`,
          amountInCents: item.subtotalInCents,
        }))}
        totalInCents={data.totalInCents}
      />

      <FeedbackMessage message={retry.error?.message ?? cancel.error?.message} />
      {data.canRetryPayment ? (
        <>
          <AppButton
            title="Pagar agora"
            onPress={() => retry.mutate()}
            loading={retry.isPending}
            loadingLabel="Abrindo pagamento"
          />
          <AppButton
            title="Cancelar pedido"
            variant="secondary"
            onPress={confirmCancel}
            loading={cancel.isPending}
            loadingLabel="Cancelando"
          />
        </>
      ) : null}
    </Screen>
  );
}
