import { useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { Card } from '../../components/Card';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { Section } from '../../components/Section';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useApi } from '../../contexts/AuthContext';
import { useApiQuery } from '../../hooks/useApiQuery';
import { toApiError } from '../../services/errors';
import { useTheme } from '../../theme/ThemeContext';

interface ReportData {
  name: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number | null>[];
}

const REPORTS = [
  { value: 'revenue', label: 'Faturamento' },
  { value: 'no-show', label: 'No-show' },
  { value: 'technicians', label: 'Técnicos' },
  { value: 'products', label: 'Produtos' },
];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** RF-GES-02/05: relatórios em tabela de texto e exportação em CSV. */
export function ReportsScreen() {
  const api = useApi();
  const { colors } = useTheme();
  const [report, setReport] = useState('revenue');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string>();

  const valid = (!from || DATE.test(from)) && (!to || DATE.test(to));
  const params = new URLSearchParams();
  if (DATE.test(from)) params.set('from', from);
  if (DATE.test(to)) params.set('to', to);
  const query = params.toString();

  const data = useApiQuery<ReportData>(
    ['admin', 'report', report, query],
    async (client) =>
      (await client.get<ReportData>(`/v1/admin/reports/${report}${query ? `?${query}` : ''}`)).data,
    { enabled: valid, staleTime: 0 },
  );

  async function download() {
    setError(undefined);
    try {
      const csvQuery = new URLSearchParams(params);
      csvQuery.set('format', 'csv');
      const response = await api.get<string>(`/v1/admin/reports/${report}?${csvQuery}`, {
        responseType: 'text',
      });
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${report}.csv`;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ title: `${report}.csv`, message: response.data });
      }
    } catch (caught) {
      setError(toApiError(caught).message);
    }
  }

  return (
    <Screen>
      <ScreenTitle>Relatórios</ScreenTitle>
      <ChoiceChips groupLabel="Relatório" options={REPORTS} value={report} onChange={setReport} />
      <AppTextField
        label="De (AAAA-MM-DD, opcional)"
        value={from}
        onChangeText={setFrom}
        error={from && !DATE.test(from) ? 'Use o formato AAAA-MM-DD.' : undefined}
      />
      <AppTextField
        label="Até (AAAA-MM-DD, opcional)"
        value={to}
        onChangeText={setTo}
        error={to && !DATE.test(to) ? 'Use o formato AAAA-MM-DD.' : undefined}
      />
      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
        Sem datas, mostra os últimos 30 dias.
      </Text>
      <FeedbackMessage message={error} />
      <AppButton title="Baixar CSV" variant="secondary" onPress={download} disabled={!valid} />

      <Section title="Resultado">
        <ListState
          loading={data.isLoading}
          error={data.error}
          isEmpty={(data.data?.rows.length ?? 0) === 0}
          emptyTitle="Sem dados no período"
          onRetry={() => data.refetch()}
        >
          {data.data?.rows.map((row, index) => (
            <Card
              key={index}
              accessibilityLabel={data
                .data!.columns.map((column) => `${column.label}: ${row[column.key] ?? '-'}`)
                .join(', ')}
            >
              <View style={{ gap: 2 }}>
                {data.data!.columns.map((column) => (
                  <Text key={column.key} style={{ color: colors.textPrimary, fontSize: 14 }}>
                    {column.label}: {String(row[column.key] ?? '-')}
                  </Text>
                ))}
              </View>
            </Card>
          ))}
        </ListState>
      </Section>
    </Screen>
  );
}
