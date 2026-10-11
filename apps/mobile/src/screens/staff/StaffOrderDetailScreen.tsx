import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { PriceSummary } from '../../components/PriceSummary';
import { Screen } from '../../components/Screen';
import { InfoRow, Section } from '../../components/Section';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useStaffOrder, useStaffOrderStatus } from '../../hooks/useStaff';
import { ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatDateTime } from '../../utils/format';

export function StaffOrderDetailScreen({
  route,
}: NativeStackScreenProps<StaffStackParamList, 'StaffOrderDetail'>) {
  const { id } = route.params;
  const { colors } = useTheme();
  const order = useStaffOrder(id);
  const change = useStaffOrderStatus(id);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();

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

  function cancel() {
    if (reason.trim().length < 3) {
      setError('Informe o motivo do cancelamento.');
      return;
    }
    setError(undefined);
    change.mutate({ status: 'CANCELLED', reason: reason.trim() });
  }

  return (
    <Screen>
      <ScreenTitle>Pedido da loja</ScreenTitle>
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
        {ORDER_STATUS_LABEL[data.status]}
      </Text>
      <Section title="Cliente">
        <InfoRow label="Nome" value={data.customer.name} />
        {data.customer.phone ? <InfoRow label="Telefone" value={data.customer.phone} /> : null}
        <InfoRow label="Feito em" value={formatDateTime(data.createdAt)} />
      </Section>
      <PriceSummary
        lines={data.items.map((item) => ({
          key: item.id,
          label: `${item.quantity}× ${item.productName}`,
          amountInCents: item.subtotalInCents,
        }))}
        totalInCents={data.totalInCents}
      />
      <FeedbackMessage message={error ?? change.error?.message} />

      {data.status === 'CONFIRMED' ? (
        <AppButton
          title="Iniciar separação"
          onPress={() => change.mutate({ status: 'PREPARING' })}
          loading={change.isPending}
        />
      ) : null}
      {data.status === 'PREPARING' ? (
        <AppButton
          title="Marcar como pronto para retirada"
          onPress={() => change.mutate({ status: 'READY_FOR_PICKUP' })}
          loading={change.isPending}
        />
      ) : null}
      {data.status === 'READY_FOR_PICKUP' ? (
        <AppButton
          title="Confirmar retirada"
          onPress={() => change.mutate({ status: 'COMPLETED' })}
          loading={change.isPending}
        />
      ) : null}
      {['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'].includes(data.status) ? (
        <>
          <AppTextField label="Motivo do cancelamento" value={reason} onChangeText={setReason} />
          <AppButton title="Cancelar pedido" variant="secondary" onPress={cancel} />
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
            O estoque volta automaticamente. O reembolso é feito no Mercado Pago.
          </Text>
        </>
      ) : null}
    </Screen>
  );
}
