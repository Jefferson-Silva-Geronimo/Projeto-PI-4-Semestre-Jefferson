import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useAddPayment, useStaffWorkOrder } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency } from '../../utils/format';

const METHODS = [
  { value: 'PIX', label: 'Pix' },
  { value: 'CREDIT_CARD', label: 'Cartão de crédito' },
  { value: 'DEBIT_CARD', label: 'Cartão de débito' },
  { value: 'CASH', label: 'Dinheiro' },
  { value: 'OTHER', label: 'Outro' },
];

const toCents = (text: string): number => Math.round(Number(text.replace(',', '.')) * 100);

/** RF-OS-08: recebimento no balcão com troco em dinheiro. */
export function PaymentScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'Payment'>) {
  const { workOrderId } = route.params;
  const { colors } = useTheme();
  const order = useStaffWorkOrder(workOrderId);
  const pay = useAddPayment(workOrderId);
  const [method, setMethod] = useState('PIX');
  const [amount, setAmount] = useState('');
  const [received, setReceived] = useState('');
  const [error, setError] = useState<string>();

  const balance = order.data?.balanceInCents ?? 0;
  const amountCents = amount ? toCents(amount) : balance;
  const receivedCents = received ? toCents(received) : undefined;
  const change =
    method === 'CASH' && receivedCents && receivedCents >= amountCents
      ? receivedCents - amountCents
      : 0;

  function submit() {
    if (!(amountCents > 0)) {
      setError('Informe o valor.');
      return;
    }
    if (amountCents > balance) {
      setError(`O valor é maior que o saldo de ${formatCurrency(balance)}.`);
      return;
    }
    if (method === 'CASH' && receivedCents !== undefined && receivedCents < amountCents) {
      setError('O valor recebido não pode ser menor que o valor pago.');
      return;
    }
    setError(undefined);
    pay.mutate(
      {
        method,
        amountInCents: amountCents,
        receivedInCents: method === 'CASH' ? receivedCents : undefined,
      },
      { onSuccess: () => navigation.goBack() },
    );
  }

  return (
    <Screen>
      <ScreenTitle>Receber pagamento</ScreenTitle>
      <Text style={{ color: colors.textPrimary, fontSize: 18 }}>
        Saldo a pagar: {formatCurrency(balance)}
      </Text>
      <FeedbackMessage message={error ?? pay.error?.message} />
      <ChoiceChips
        groupLabel="Forma de pagamento"
        options={METHODS}
        value={method}
        onChange={setMethod}
      />
      <AppTextField
        label="Valor a receber (em branco = saldo total)"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        hint="Exemplo: 120,00"
      />
      {method === 'CASH' ? (
        <>
          <AppTextField
            label="Valor entregue pelo cliente"
            value={received}
            onChangeText={setReceived}
            keyboardType="decimal-pad"
          />
          {change > 0 ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700' }}
            >
              Troco: {formatCurrency(change)}
            </Text>
          ) : null}
        </>
      ) : null}
      <AppButton
        title="Confirmar recebimento"
        onPress={submit}
        loading={pay.isPending}
        loadingLabel="Registrando"
      />
    </Screen>
  );
}
