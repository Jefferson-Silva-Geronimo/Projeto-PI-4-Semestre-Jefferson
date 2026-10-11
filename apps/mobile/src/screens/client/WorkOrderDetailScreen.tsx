import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image, Text, View } from 'react-native';
import { ApprovalCard } from '../../components/ApprovalCard';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { PriceSummary } from '../../components/PriceSummary';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { StatusTimeline, type TimelineStep } from '../../components/StatusTimeline';
import { VehicleCard } from '../../components/VehicleCard';
import { useApproval, useWorkOrder } from '../../hooks/useWorkOrders';
import { WORK_ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatDate, formatDateTime } from '../../utils/format';

const STAGE_LABEL = {
  CHECK_IN: 'Entrada',
  DAMAGE: 'Avaria',
  PROGRESS: 'Andamento',
  CHECK_OUT: 'Saída',
} as const;

export function WorkOrderDetailScreen({
  route,
}: NativeStackScreenProps<ClientStackParamList, 'WorkOrderDetail'>) {
  const { id } = route.params;
  const focused = useIsFocused();
  const workOrder = useWorkOrder(id, focused);
  const approval = useApproval(id);
  const { colors } = useTheme();

  if (workOrder.isLoading) {
    return (
      <Screen>
        <LoadingIndicator />
      </Screen>
    );
  }
  if (workOrder.error || !workOrder.data) {
    return (
      <Screen>
        <ErrorState
          message={workOrder.error?.message ?? 'Ordem de serviço não encontrada.'}
          onRetry={() => workOrder.refetch()}
        />
      </Screen>
    );
  }

  const data = workOrder.data;
  const pending = data.items.filter((item) => item.approvalStatus === 'PENDING');
  const counted = data.items.filter(
    (item) => item.approvalStatus === 'NOT_REQUIRED' || item.approvalStatus === 'APPROVED',
  );
  const rejected = data.items.filter((item) => item.approvalStatus === 'REJECTED');

  const steps: TimelineStep[] = [
    { key: 'open', label: 'Aberta', detail: formatDateTime(data.createdAt) },
    {
      key: 'progress',
      label: 'Em andamento',
      detail: data.startedAt ? formatDateTime(data.startedAt) : undefined,
    },
    {
      key: 'ready',
      label: 'Pronta para retirada',
      detail: data.readyAt ? formatDateTime(data.readyAt) : undefined,
    },
    {
      key: 'delivered',
      label: 'Entregue',
      detail: data.deliveredAt ? formatDateTime(data.deliveredAt) : undefined,
    },
  ];
  const currentIndex =
    data.status === 'OPEN'
      ? 0
      : data.status === 'IN_PROGRESS' || data.status === 'AWAITING_APPROVAL'
        ? 1
        : data.status === 'READY'
          ? 2
          : data.status === 'DELIVERED'
            ? 3
            : data.startedAt
              ? 1
              : 0;

  const header = (text: string) => (
    <Text
      accessibilityRole="header"
      style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}
    >
      {text}
    </Text>
  );

  return (
    <Screen>
      <ScreenTitle>{`Ordem de serviço ${data.number}`}</ScreenTitle>
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
        {WORK_ORDER_STATUS_LABEL[data.status]}
      </Text>
      <VehicleCard vehicle={data.vehicle} />

      <FeedbackMessage message={approval.error?.message} />
      {pending.map((item) => (
        <ApprovalCard
          key={item.id}
          description={item.description}
          quantity={item.quantity}
          amountInCents={item.subtotalInCents}
          busy={approval.isPending}
          onDecide={(decision) => approval.mutate({ itemId: item.id, decision })}
        />
      ))}
      {approval.isSuccess ? (
        <FeedbackMessage kind="success" message="Sua decisão foi registrada." />
      ) : null}

      <View style={{ gap: 8 }}>
        {header('Andamento')}
        <StatusTimeline
          steps={steps}
          currentIndex={currentIndex}
          cancelled={data.status === 'CANCELLED'}
        />
      </View>

      <View style={{ gap: 8 }}>
        {header('Itens e valores')}
        <PriceSummary
          lines={[
            ...counted.map((item) => ({
              key: item.id,
              label: `${item.quantity > 1 ? `${item.quantity}× ` : ''}${item.description}`,
              amountInCents: item.subtotalInCents,
              note:
                item.kind === 'DISCOUNT' && item.reason ? `Desconto: ${item.reason}` : undefined,
            })),
            ...pending.map((item) => ({
              key: item.id,
              label: item.description,
              amountInCents: item.subtotalInCents,
              note: 'Aguardando aprovação (não somado)',
            })),
          ]}
          totalInCents={data.totalInCents}
          paidInCents={data.paidInCents}
        />
        {rejected.length > 0 ? (
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
            Recusado por você: {rejected.map((item) => item.description).join(', ')}.
          </Text>
        ) : null}
        <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
          O pagamento é feito na loja, na retirada do veículo.
        </Text>
      </View>

      {data.warrantyUntil ? (
        <Text style={{ color: colors.textPrimary, fontSize: 16 }}>
          Garantia até {formatDate(data.warrantyUntil)}.
        </Text>
      ) : null}

      {data.photos.length > 0 ? (
        <View style={{ gap: 8 }}>
          {header('Fotos')}
          {data.photos.map((photo) => (
            <View key={photo.id} style={{ gap: 4 }}>
              <Image
                source={{ uri: photo.url }}
                accessibilityLabel={`${STAGE_LABEL[photo.stage]}: ${photo.caption}`}
                style={{ width: '100%', height: 200, borderRadius: 12 }}
                resizeMode="cover"
              />
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                {STAGE_LABEL[photo.stage]}: {photo.caption}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
