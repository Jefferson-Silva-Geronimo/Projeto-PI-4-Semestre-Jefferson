import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { formatCurrency } from '../utils/format';
import { AppButton } from './AppButton';
import { Alert } from '../utils/confirmDialog';

interface ApprovalCardProps {
  description: string;
  quantity: number;
  amountInCents: number;
  busy?: boolean;
  onDecide: (decision: 'APPROVE' | 'REJECT') => void;
}

/**
 * Pedido de aprovação de item extra: valor claro e confirmação antes de decidir, para evitar
 * toque acidental em uma decisão financeira.
 */
export function ApprovalCard({
  description,
  quantity,
  amountInCents,
  busy,
  onDecide,
}: ApprovalCardProps) {
  const { colors, borderWidth } = useTheme();
  const amount = formatCurrency(amountInCents);

  function confirm(decision: 'APPROVE' | 'REJECT') {
    const approve = decision === 'APPROVE';
    Alert.alert(
      approve ? 'Aprovar item' : 'Recusar item',
      `${description}, ${amount}. ${approve ? 'Confirmar aprovação?' : 'Confirmar recusa?'}`,
      [
        { text: 'Voltar', style: 'cancel' },
        { text: approve ? 'Aprovar' : 'Recusar', onPress: () => onDecide(decision) },
      ],
    );
  }

  return (
    <View
      style={{
        gap: 8,
        padding: 16,
        borderRadius: 12,
        borderWidth: Math.max(borderWidth, 2),
        borderColor: colors.warningText,
        backgroundColor: colors.warningBg,
      }}
    >
      <Text style={{ color: colors.warningText, fontSize: 14, fontWeight: '700' }}>
        Aprovação pendente
      </Text>
      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
        {quantity > 1 ? `${quantity}× ` : ''}
        {description}
      </Text>
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700' }}>{amount}</Text>
      <AppButton title="Aprovar" onPress={() => confirm('APPROVE')} disabled={busy} />
      <AppButton
        title="Recusar"
        variant="secondary"
        onPress={() => confirm('REJECT')}
        disabled={busy}
      />
    </View>
  );
}
