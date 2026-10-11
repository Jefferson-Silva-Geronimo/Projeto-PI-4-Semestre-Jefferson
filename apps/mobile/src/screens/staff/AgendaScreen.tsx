import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { Card } from '../../components/Card';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { StatusBadge, type StatusKey } from '../../components/StatusBadge';
import { useAgenda } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatTime, localDateLabel, localDateString } from '../../utils/format';

/** Agenda do dia em lista agrupada por box (cabeçalhos), não só em grade visual. */
export function AgendaScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StaffStackParamList>>();
  const { colors } = useTheme();
  const days = useMemo(() => Array.from({ length: 8 }, (_, i) => localDateString(i)), []);
  const [date, setDate] = useState(days[0]!);
  const agenda = useAgenda(date);

  const grouped = useMemo(() => {
    const map = new Map<string, NonNullable<typeof agenda.data>>();
    for (const item of agenda.data ?? []) {
      const list = map.get(item.bay.name) ?? [];
      list.push(item);
      map.set(item.bay.name, list);
    }
    return [...map.entries()];
  }, [agenda.data]);

  return (
    <Screen>
      <ScreenTitle>Agenda</ScreenTitle>
      <AppButton
        title="Novo agendamento"
        onPress={() => navigation.navigate('NewAppointment', {})}
      />
      <ChoiceChips
        groupLabel="Dia"
        value={date}
        onChange={setDate}
        options={days.map((day, index) => ({
          value: day,
          label: `${day.slice(8)}/${day.slice(5, 7)}`,
          description: index === 0 ? 'hoje' : localDateLabel(day).split(',')[0],
        }))}
      />
      <ListState
        loading={agenda.isLoading}
        error={agenda.error}
        isEmpty={grouped.length === 0}
        emptyTitle="Sem agendamentos neste dia"
        onRetry={() => agenda.refetch()}
      >
        {grouped.map(([bay, items]) => (
          <Card key={bay} style={{ gap: 8 }}>
            <Text
              accessibilityRole="header"
              style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700' }}
            >
              {bay}
            </Text>
            {items.map((item) => (
              <Card
                key={item.id}
                onPress={() => navigation.navigate('StaffAppointment', { id: item.id })}
                accessibilityLabel={`${formatTime(item.startsAt)}, ${item.customer.name}, ${item.vehicle.make} ${item.vehicle.model}, ${item.items
                  .map((i) => i.serviceName)
                  .join(', ')}`}
              >
                <StatusBadge status={item.status as StatusKey} />
                <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                  {formatTime(item.startsAt)} · {item.customer.name}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                  {item.vehicle.make} {item.vehicle.model} ·{' '}
                  {item.items.map((i) => i.serviceName).join(', ')}
                </Text>
              </Card>
            ))}
          </Card>
        ))}
      </ListState>
    </Screen>
  );
}
