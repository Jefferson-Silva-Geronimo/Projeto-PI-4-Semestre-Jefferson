import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { formatCurrency } from '../utils/format';

export interface PriceLine {
  key: string;
  label: string;
  /** Valor em centavos; negativo para desconto. */
  amountInCents: number;
  /** Texto adicional (ex.: "Aguardando aprovação"). */
  note?: string;
}

interface PriceSummaryProps {
  lines: PriceLine[];
  totalInCents: number;
  paidInCents?: number;
}

/** Itens, total e saldo: cada linha é lida de uma vez ("Troca de óleo, R$ 120,00"). */
export function PriceSummary({ lines, totalInCents, paidInCents }: PriceSummaryProps) {
  const { colors } = useTheme();
  const balance = paidInCents === undefined ? undefined : Math.max(totalInCents - paidInCents, 0);

  const row = (key: string, label: string, value: string, bold = false, note?: string) => (
    <View
      key={key}
      accessible
      accessibilityLabel={`${label}, ${value}${note ? `, ${note}` : ''}`}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: bold ? '700' : '400' }}>
          {label}
        </Text>
        {note ? <Text style={{ color: colors.textSecondary, fontSize: 14 }}>{note}</Text> : null}
      </View>
      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: bold ? '700' : '400' }}>
        {value}
      </Text>
    </View>
  );

  return (
    <View style={{ gap: 8 }}>
      {lines.map((line) =>
        row(line.key, line.label, formatCurrency(line.amountInCents), false, line.note),
      )}
      {row('total', 'Total', formatCurrency(totalInCents), true)}
      {paidInCents !== undefined ? row('paid', 'Pago', formatCurrency(paidInCents)) : null}
      {balance !== undefined && balance > 0
        ? row('balance', 'Saldo a pagar', formatCurrency(balance), true)
        : null}
    </View>
  );
}
