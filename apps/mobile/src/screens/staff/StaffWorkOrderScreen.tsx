import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { Card } from '../../components/Card';
import { ChoiceChips } from '../../components/ChoiceChips';
import { describeDamage } from '../../components/DamageEditor';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { PriceSummary } from '../../components/PriceSummary';
import { Screen } from '../../components/Screen';
import { InfoRow, Section } from '../../components/Section';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useAuth } from '../../contexts/AuthContext';
import { useApiQuery } from '../../hooks/useApiQuery';
import {
  useManualApproval,
  usePatchWorkOrder,
  useRemoveWorkOrderItem,
  useStaffWorkOrder,
  useWorkOrderAction,
  type WorkOrderAction,
} from '../../hooks/useStaff';
import { STAFF_WORK_ORDER_STATUS_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { maskPlate } from '../../utils/plate';
import { Alert } from '../../utils/confirmDialog';

const METHOD: Record<string, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  CASH: 'Dinheiro',
  OTHER: 'Outro',
};

export function StaffWorkOrderScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'StaffWorkOrder'>) {
  const { id } = route.params;
  const { user } = useAuth();
  const { colors } = useTheme();
  const order = useStaffWorkOrder(id);
  const action = useWorkOrderAction(id);
  const removeItem = useRemoveWorkOrderItem(id);
  const manual = useManualApproval(id);
  const patch = usePatchWorkOrder(id);
  const technicians = useApiQuery<{ id: string; name: string }[]>(
    ['staff', 'technicians'],
    async (api) =>
      (await api.get<{ data: { id: string; name: string }[] }>('/v1/staff/technicians')).data.data,
    { enabled: user?.role !== 'TECNICO' },
  );
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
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
          message={order.error?.message ?? 'Ordem de serviço não encontrada.'}
          onRetry={() => order.refetch()}
        />
      </Screen>
    );
  }

  const data = order.data;
  const isTech = user?.role === 'TECNICO';
  const isAdmin = user?.role === 'ADMIN';
  const editable = ['OPEN', 'AWAITING_APPROVAL', 'IN_PROGRESS'].includes(data.status);
  const pending = data.items.filter((item) => item.approvalStatus === 'PENDING');
  const counted = data.items.filter((item) =>
    ['NOT_REQUIRED', 'APPROVED'].includes(item.approvalStatus),
  );

  function run(next: WorkOrderAction, extra: { reason?: string; allowBalanceDue?: boolean } = {}) {
    setError(undefined);
    action.mutate({ action: next, ...extra });
  }

  function confirmCancel() {
    if (reason.trim().length < 3) {
      setError('Informe o motivo do cancelamento.');
      return;
    }
    Alert.alert('Cancelar ordem de serviço', 'As peças voltam ao estoque. Confirmar?', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Cancelar OS',
        style: 'destructive',
        onPress: () => run('cancel', { reason: reason.trim() }),
      },
    ]);
  }

  function deliverWithBalance() {
    if (reason.trim().length < 3) {
      setError('Informe o motivo para entregar com saldo devedor.');
      return;
    }
    run('deliver', { allowBalanceDue: true, reason: reason.trim() });
  }

  const header = (
    <>
      <ScreenTitle>{`Ordem de serviço ${data.number}`}</ScreenTitle>
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
        {STAFF_WORK_ORDER_STATUS_LABEL[data.status]}
      </Text>
    </>
  );

  return (
    <Screen>
      {header}
      <FeedbackMessage
        message={
          error ??
          action.error?.message ??
          removeItem.error?.message ??
          manual.error?.message ??
          patch.error?.message
        }
      />

      <Section title="Atendimento">
        <InfoRow label="Cliente" value={data.customer.name} />
        {data.customer.phone ? <InfoRow label="Telefone" value={data.customer.phone} /> : null}
        <InfoRow
          label="Veículo"
          value={`${data.vehicle.make} ${data.vehicle.model}, ${maskPlate(data.vehicle.plate)}`}
        />
        {data.odometerKm !== null ? (
          <InfoRow label="Quilometragem" value={`${data.odometerKm.toLocaleString('pt-BR')} km`} />
        ) : null}
        {data.fuelLevel !== null ? (
          <InfoRow label="Combustível" value={`${data.fuelLevel}%`} />
        ) : null}
        {data.belongings ? <InfoRow label="Pertences" value={data.belongings} /> : null}
        {data.checkInNotes ? <InfoRow label="Observações" value={data.checkInNotes} /> : null}
        {data.technician ? <InfoRow label="Técnico" value={data.technician.name} /> : null}
        {data.bay ? <InfoRow label="Box" value={data.bay.name} /> : null}
        {data.damages?.map((damage, index) => (
          <Text key={index} style={{ color: colors.textPrimary, fontSize: 16 }}>
            Avaria: {describeDamage(damage)}
          </Text>
        ))}
      </Section>

      {!isTech && editable && (technicians.data?.length ?? 0) > 0 ? (
        <ChoiceChips
          groupLabel="Técnico responsável"
          value={data.technician?.id ?? null}
          onChange={(technicianId) => patch.mutate({ assignedToId: technicianId })}
          options={(technicians.data ?? []).map((tech) => ({ value: tech.id, label: tech.name }))}
        />
      ) : null}

      <Section title="Itens">
        {data.items.map((item) => (
          <Card
            key={item.id}
            highlight={item.approvalStatus === 'PENDING'}
            accessibilityLabel={`${item.description}, ${formatCurrency(item.subtotalInCents)}, ${
              item.approvalStatus === 'PENDING'
                ? 'aguardando aprovação'
                : item.approvalStatus === 'REJECTED'
                  ? 'recusado'
                  : item.approvalStatus === 'APPROVED'
                    ? 'aprovado'
                    : 'incluído'
            }`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
              {item.quantity > 1 ? `${item.quantity}× ` : ''}
              {item.description}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {formatCurrency(item.subtotalInCents)}
              {item.approvalStatus === 'PENDING' ? ' · aguardando aprovação do cliente' : ''}
              {item.approvalStatus === 'REJECTED' ? ' · recusado pelo cliente' : ''}
              {item.approvalStatus === 'APPROVED' && item.approvalChannel
                ? ` · aprovado (${item.approvalChannel === 'APP' ? 'app' : item.approvalChannel === 'PHONE' ? 'telefone' : 'balcão'})`
                : ''}
            </Text>
            {editable ? (
              <AppButton
                title="Remover item"
                variant="secondary"
                accessibilityHint={`Remove ${item.description}`}
                onPress={() => removeItem.mutate(item.id)}
              />
            ) : null}
          </Card>
        ))}
        {editable ? (
          <AppButton
            title="Adicionar item"
            variant="secondary"
            onPress={() => navigation.navigate('AddItem', { workOrderId: id })}
          />
        ) : null}
        <PriceSummary
          lines={counted.map((item) => ({
            key: item.id,
            label: item.description,
            amountInCents: item.subtotalInCents,
          }))}
          totalInCents={data.totalInCents}
          paidInCents={data.paidInCents}
        />
      </Section>

      {!isTech && pending.length > 0 ? (
        <Section title="Aprovação por telefone ou balcão">
          <AppTextField
            label="Observação (obrigatória)"
            value={note}
            onChangeText={setNote}
            hint="Ex.: cliente autorizou por telefone"
          />
          {pending.map((item) => (
            <View key={item.id} style={{ gap: 8 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 16 }}>{item.description}</Text>
              <AppButton
                title="Aprovado por telefone"
                variant="secondary"
                accessibilityHint={`Registra aprovação de ${item.description}`}
                onPress={() => {
                  if (note.trim().length < 3) return setError('Informe uma observação.');
                  manual.mutate({ itemId: item.id, decision: 'APPROVE', channel: 'PHONE', note });
                }}
              />
              <AppButton
                title="Recusado por telefone"
                variant="secondary"
                onPress={() => {
                  if (note.trim().length < 3) return setError('Informe uma observação.');
                  manual.mutate({ itemId: item.id, decision: 'REJECT', channel: 'PHONE', note });
                }}
              />
            </View>
          ))}
        </Section>
      ) : null}

      <Section title="Pagamentos">
        {data.payments.filter((p) => p.status === 'APPROVED').length === 0 ? (
          <Text style={{ color: colors.textSecondary, fontSize: 16 }}>Nenhum pagamento.</Text>
        ) : (
          data.payments
            .filter((p) => p.status === 'APPROVED')
            .map((payment) => (
              <Text key={payment.id} style={{ color: colors.textPrimary, fontSize: 16 }}>
                {METHOD[payment.method ?? 'OTHER']}: {formatCurrency(payment.amountInCents)}
                {payment.changeInCents > 0
                  ? ` (troco ${formatCurrency(payment.changeInCents)})`
                  : ''}
                {payment.paidAt ? ` · ${formatDateTime(payment.paidAt)}` : ''}
              </Text>
            ))
        )}
        {!isTech && data.status !== 'CANCELLED' && data.balanceInCents > 0 ? (
          <AppButton
            title="Receber pagamento"
            onPress={() => navigation.navigate('Payment', { workOrderId: id })}
          />
        ) : null}
      </Section>

      <Section title="Fotos">
        {data.photos.map((photo) => (
          <Text key={photo.id} style={{ color: colors.textPrimary, fontSize: 16 }}>
            {photo.caption}
          </Text>
        ))}
        {editable ? (
          <AppButton
            title="Adicionar foto por link"
            variant="secondary"
            onPress={() => navigation.navigate('AddPhoto', { workOrderId: id })}
          />
        ) : null}
      </Section>

      <Section title="Ações">
        {data.status === 'OPEN' ? (
          <AppButton
            title="Iniciar serviço"
            onPress={() => run('start')}
            loading={action.isPending}
          />
        ) : null}
        {data.status === 'IN_PROGRESS' ? (
          <AppButton
            title="Marcar como pronta"
            onPress={() => run('ready')}
            loading={action.isPending}
          />
        ) : null}
        {data.status === 'READY' && !isTech ? (
          <>
            <AppButton
              title="Entregar veículo"
              onPress={() => run('deliver')}
              loading={action.isPending}
            />
            <AppButton title="Retrabalho" variant="secondary" onPress={() => run('rework')} />
          </>
        ) : null}
        {!isTech && (editable || data.status === 'READY') ? (
          <>
            <AppTextField
              label={
                isAdmin ? 'Motivo (cancelamento ou entrega com saldo)' : 'Motivo do cancelamento'
              }
              value={reason}
              onChangeText={setReason}
            />
            {isAdmin && data.status === 'READY' && data.balanceInCents > 0 ? (
              <AppButton
                title="Entregar com saldo devedor"
                variant="secondary"
                onPress={deliverWithBalance}
              />
            ) : null}
            {editable ? (
              <AppButton
                title="Cancelar ordem de serviço"
                variant="secondary"
                onPress={confirmCancel}
              />
            ) : null}
          </>
        ) : null}
      </Section>
    </Screen>
  );
}
