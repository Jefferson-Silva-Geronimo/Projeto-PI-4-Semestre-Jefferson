import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Card } from '../../components/Card';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { Section } from '../../components/Section';
import { useAuth } from '../../contexts/AuthContext';
import { useDashboard } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency, formatDateTime } from '../../utils/format';

// Rótulos na visão da equipe (não os textos dirigidos ao cliente).
const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Abertas',
  AWAITING_APPROVAL: 'Aguardando aprovação do cliente',
  IN_PROGRESS: 'Em andamento',
  READY: 'Prontas para retirada',
};

/** Indicadores lado a lado quando cabem, em coluna única em telas muito estreitas. */
function IndicatorGrid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{children}</View>;
}

/** Cada indicador é um único elemento acessível ("Aprovações pendentes: 2"). */
function Indicator({
  label,
  value,
  note,
  alert,
}: {
  label: string;
  value: string | number;
  note?: string;
  alert?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Card
      accessibilityLabel={`${label}: ${value}${note ? `, ${note}` : ''}`}
      highlight={alert}
      style={{ flexGrow: 1, flexBasis: 150 }}
    >
      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>{label}</Text>
      <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '700' }}>{value}</Text>
      {note ? <Text style={{ color: colors.textSecondary, fontSize: 14 }}>{note}</Text> : null}
    </Card>
  );
}

export function DashboardScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StaffStackParamList>>();
  const { user } = useAuth();
  const dashboard = useDashboard();
  const data = dashboard.data;
  const { colors } = useTheme();

  return (
    <Screen>
      <ScreenTitle>{`Painel · ${user?.name.split(' ')[0] ?? ''}`}</ScreenTitle>
      <ListState
        loading={dashboard.isLoading}
        error={dashboard.error}
        isEmpty={!data}
        emptyTitle="Sem dados"
        onRetry={() => dashboard.refetch()}
      >
        {data ? (
          <>
            <Section title="Pátio">
              <IndicatorGrid>
                <Indicator label="Veículos no pátio" value={data.vehiclesInYard} />
                {Object.entries(data.workOrdersByStatus).map(([status, count]) => (
                  <Indicator key={status} label={STATUS_LABEL[status] ?? status} value={count} />
                ))}
                <Indicator
                  label="Aprovações pendentes"
                  value={data.pendingApprovals.count}
                  alert={data.pendingApprovals.count > 0}
                  note={
                    data.pendingApprovals.oldestRequestedAt
                      ? `a mais antiga desde ${formatDateTime(data.pendingApprovals.oldestRequestedAt)}`
                      : undefined
                  }
                />
              </IndicatorGrid>
            </Section>

            {data.ordersAwaiting !== undefined ? (
              <Section title="Loja">
                <IndicatorGrid>
                  <Indicator
                    label="Pedidos aguardando preparo"
                    value={data.ordersAwaiting}
                    alert={data.ordersAwaiting > 0}
                  />
                  {(data.lowStock ?? []).map((product) => (
                    <Indicator
                      key={product.id}
                      label={`Estoque baixo: ${product.name}`}
                      value={product.stock}
                      note={`mínimo ${product.minStock}`}
                      alert
                    />
                  ))}
                </IndicatorGrid>
              </Section>
            ) : null}

            {data.occupancyToday ? (
              <Section title="Ocupação de hoje">
                <IndicatorGrid>
                  {data.occupancyToday.map((bay) => (
                    <Indicator
                      key={bay.bayId}
                      label={bay.name}
                      value={`${Math.round(bay.ratio * 100)}%`}
                      note={`${bay.busyMinutes} de ${bay.openMinutes} minutos`}
                    />
                  ))}
                </IndicatorGrid>
              </Section>
            ) : null}

            {data.upcomingAppointments ? (
              <Section title="Próximos horários">
                {data.upcomingAppointments.length === 0 ? (
                  <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
                    Nenhum agendamento próximo.
                  </Text>
                ) : (
                  data.upcomingAppointments.map((item) => (
                    <Card
                      key={item.id}
                      onPress={() => navigation.navigate('StaffAppointment', { id: item.id })}
                      accessibilityLabel={`${formatDateTime(item.startsAt)}, ${item.customer.name}, ${item.vehicle.make} ${item.vehicle.model}`}
                    >
                      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                        {formatDateTime(item.startsAt)}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                        {item.customer.name} · {item.vehicle.make} {item.vehicle.model}
                      </Text>
                    </Card>
                  ))
                )}
              </Section>
            ) : null}

            {data.revenueToday ? (
              <Section title="Faturamento de hoje">
                <IndicatorGrid>
                  <Indicator
                    label="Total recebido"
                    value={formatCurrency(data.revenueToday.totalInCents)}
                  />
                  {data.revenueToday.byMethod.map((row) => (
                    <Indicator
                      key={row.method ?? 'outro'}
                      label={row.method ?? 'Outro'}
                      value={formatCurrency(row.amountInCents)}
                    />
                  ))}
                </IndicatorGrid>
              </Section>
            ) : null}
          </>
        ) : null}
      </ListState>
    </Screen>
  );
}
