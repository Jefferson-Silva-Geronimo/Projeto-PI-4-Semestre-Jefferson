import type { Settings } from '@autocenter/contracts';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppCheckbox } from '../../components/AppCheckbox';
import { AppTextField } from '../../components/AppTextField';
import { Card } from '../../components/Card';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { Section } from '../../components/Section';
import { ScreenTitle } from '../../components/ScreenTitle';
import {
  useBays,
  useBusinessHours,
  useCreateException,
  useDeleteException,
  useExceptions,
  useSaveBay,
  useSaveBusinessHours,
  useSaveSettings,
  useSettings,
} from '../../hooks/useAdmin';
import { useTheme } from '../../theme/ThemeContext';
import type { BusinessHourRow } from '../../types/api';

const BAY_TYPES = [
  { value: 'WASH', label: 'Lavagem' },
  { value: 'LIFT', label: 'Elevador' },
  { value: 'ALIGNMENT', label: 'Alinhamento' },
  { value: 'GENERAL', label: 'Geral' },
];
const BAY_TYPE_LABEL = Object.fromEntries(BAY_TYPES.map((t) => [t.value, t.label]));

export function BaysScreen() {
  const { colors } = useTheme();
  const bays = useBays();
  const save = useSaveBay();
  const [name, setName] = useState('');
  const [type, setType] = useState<string | null>(null);

  return (
    <Screen>
      <ScreenTitle>Boxes</ScreenTitle>
      <FeedbackMessage message={save.error?.message} />
      <ListState
        loading={bays.isLoading}
        error={bays.error}
        isEmpty={(bays.data?.length ?? 0) === 0}
        emptyTitle="Nenhum box"
        onRetry={() => bays.refetch()}
      >
        {bays.data?.map((bay) => (
          <Card
            key={bay.id}
            accessibilityLabel={`${bay.name}, ${BAY_TYPE_LABEL[bay.type]}, ${bay.active ? 'ativo' : 'inativo'}`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              {bay.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {BAY_TYPE_LABEL[bay.type]} · {bay.active ? 'ativo' : 'inativo'}
            </Text>
            <AppButton
              title={bay.active ? 'Inativar' : 'Ativar'}
              variant="secondary"
              onPress={() => save.mutate({ id: bay.id, active: !bay.active })}
            />
          </Card>
        ))}
      </ListState>
      <Section title="Novo box">
        <AppTextField label="Nome" value={name} onChangeText={setName} />
        <ChoiceChips groupLabel="Tipo" options={BAY_TYPES} value={type} onChange={setType} />
        <AppButton
          title="Adicionar box"
          disabled={name.trim().length < 2 || !type}
          onPress={() =>
            save.mutate(
              { name: name.trim(), type: type!, active: true },
              {
                onSuccess: () => {
                  setName('');
                  setType(null);
                },
              },
            )
          }
        />
      </Section>
    </Screen>
  );
}

const WEEKDAYS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export function BusinessHoursScreen() {
  const hours = useBusinessHours();
  const save = useSaveBusinessHours();
  const [rows, setRows] = useState<BusinessHourRow[]>([]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (hours.data) {
      const byDay = new Map(hours.data.map((h) => [h.weekday, h]));
      setRows(
        WEEKDAYS.map(
          (_, weekday) =>
            byDay.get(weekday) ?? {
              weekday,
              isOpen: false,
              opensAt: '08:00',
              closesAt: '18:00',
              breakStartsAt: null,
              breakEndsAt: null,
            },
        ),
      );
    }
  }, [hours.data]);

  const update = (weekday: number, patch: Partial<BusinessHourRow>) =>
    setRows((current) => current.map((r) => (r.weekday === weekday ? { ...r, ...patch } : r)));

  function submit() {
    for (const row of rows) {
      if (!row.isOpen) continue;
      const times = [
        row.opensAt,
        row.closesAt,
        row.breakStartsAt || '00:00',
        row.breakEndsAt || '00:00',
      ];
      if (!times.every((t) => TIME.test(t))) {
        setError(`${WEEKDAYS[row.weekday]}: use horários no formato HH:mm.`);
        return;
      }
    }
    setError(undefined);
    save.mutate(
      rows.map((row) => ({
        ...row,
        breakStartsAt: row.breakStartsAt || null,
        breakEndsAt: row.breakEndsAt || null,
      })),
    );
  }

  return (
    <Screen>
      <ScreenTitle>Horários de funcionamento</ScreenTitle>
      <FeedbackMessage message={error ?? save.error?.message} />
      {save.isSuccess ? <FeedbackMessage kind="success" message="Horários salvos." /> : null}
      {rows.map((row) => (
        <Section key={row.weekday} title={WEEKDAYS[row.weekday]!}>
          <AppCheckbox
            label="Aberto neste dia"
            checked={row.isOpen}
            onChange={(isOpen) => update(row.weekday, { isOpen })}
          />
          {row.isOpen ? (
            <>
              <AppTextField
                label={`${WEEKDAYS[row.weekday]}: abre às`}
                value={row.opensAt}
                onChangeText={(opensAt) => update(row.weekday, { opensAt })}
                hint="HH:mm"
              />
              <AppTextField
                label={`${WEEKDAYS[row.weekday]}: fecha às`}
                value={row.closesAt}
                onChangeText={(closesAt) => update(row.weekday, { closesAt })}
                hint="HH:mm"
              />
              <AppTextField
                label={`${WEEKDAYS[row.weekday]}: início do almoço (opcional)`}
                value={row.breakStartsAt ?? ''}
                onChangeText={(v) => update(row.weekday, { breakStartsAt: v })}
              />
              <AppTextField
                label={`${WEEKDAYS[row.weekday]}: fim do almoço (opcional)`}
                value={row.breakEndsAt ?? ''}
                onChangeText={(v) => update(row.weekday, { breakEndsAt: v })}
              />
            </>
          ) : null}
        </Section>
      ))}
      <AppButton
        title="Salvar horários"
        onPress={submit}
        loading={save.isPending}
        loadingLabel="Salvando"
      />
    </Screen>
  );
}

export function ExceptionsScreen() {
  const { colors } = useTheme();
  const exceptions = useExceptions();
  const create = useCreateException();
  const remove = useDeleteException();
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [closed, setClosed] = useState(true);
  const [opensAt, setOpensAt] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [error, setError] = useState<string>();

  function submit() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || reason.trim().length < 3) {
      setError('Informe a data (AAAA-MM-DD) e o motivo.');
      return;
    }
    if (!closed && !(TIME.test(opensAt) && TIME.test(closesAt))) {
      setError('Informe a abertura e o fechamento no formato HH:mm.');
      return;
    }
    setError(undefined);
    create.mutate(
      { date, reason: reason.trim(), closed, ...(closed ? {} : { opensAt, closesAt }) },
      {
        onSuccess: () => {
          setDate('');
          setReason('');
        },
      },
    );
  }

  return (
    <Screen>
      <ScreenTitle>Datas fechadas e horários especiais</ScreenTitle>
      <FeedbackMessage message={error ?? create.error?.message ?? remove.error?.message} />
      <ListState
        loading={exceptions.isLoading}
        error={exceptions.error}
        isEmpty={(exceptions.data?.length ?? 0) === 0}
        emptyTitle="Nenhuma exceção cadastrada"
        onRetry={() => exceptions.refetch()}
      >
        {exceptions.data?.map((item) => (
          <Card
            key={item.id}
            accessibilityLabel={`${item.date.slice(0, 10)}, ${item.reason}, ${
              item.closed ? 'fechado' : `aberto das ${item.opensAt} às ${item.closesAt}`
            }`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              {item.date.slice(0, 10)} · {item.reason}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {item.closed ? 'Fechado' : `Aberto das ${item.opensAt} às ${item.closesAt}`}
            </Text>
            <AppButton title="Remover" variant="secondary" onPress={() => remove.mutate(item.id)} />
          </Card>
        ))}
      </ListState>
      <Section title="Nova exceção">
        <AppTextField
          label="Data (AAAA-MM-DD)"
          value={date}
          onChangeText={setDate}
          keyboardType="numbers-and-punctuation"
        />
        <AppTextField label="Motivo" value={reason} onChangeText={setReason} />
        <AppCheckbox label="Fechado o dia todo" checked={closed} onChange={setClosed} />
        {closed ? null : (
          <>
            <AppTextField label="Abre às (HH:mm)" value={opensAt} onChangeText={setOpensAt} />
            <AppTextField label="Fecha às (HH:mm)" value={closesAt} onChangeText={setClosesAt} />
          </>
        )}
        <AppButton title="Adicionar exceção" onPress={submit} loading={create.isPending} />
      </Section>
    </Screen>
  );
}

const FIELDS: { key: keyof Settings; label: string; hint?: string }[] = [
  { key: 'slotStepMinutes', label: 'Passo da agenda (minutos)' },
  { key: 'bufferMinutes', label: 'Intervalo entre carros (minutos)' },
  { key: 'leadTimeMinutes', label: 'Antecedência mínima (minutos)' },
  { key: 'bookingHorizonDays', label: 'Agendar com até (dias)' },
  { key: 'cancelWindowHours', label: 'Cancelamento pelo cliente até (horas antes)' },
  { key: 'noShowGraceMinutes', label: 'Tolerância para no-show (minutos)' },
  { key: 'maxActiveAppointments', label: 'Máximo de agendamentos ativos por cliente' },
  { key: 'orderTtlMinutes', label: 'Prazo para pagar pedido (minutos)' },
  { key: 'maxDiscountPercentAttendant', label: 'Desconto máximo do atendente (%)' },
  { key: 'approvalReminderMinutes', label: 'Alerta de aprovação pendente (minutos)' },
];

/** RF-GES-03: políticas editáveis da operação. */
export function PoliciesScreen() {
  const settings = useSettings();
  const save = useSaveSettings();
  const [values, setValues] = useState<Record<string, string>>({});
  const [phone, setPhone] = useState('');

  useEffect(() => {
    if (settings.data) {
      setValues(
        Object.fromEntries(FIELDS.map((f) => [f.key, String(settings.data![f.key] ?? '')])),
      );
      setPhone(settings.data.storePhone ?? '');
    }
  }, [settings.data]);

  function submit() {
    const body: Record<string, unknown> = {};
    for (const field of FIELDS) {
      const n = Number(values[field.key]);
      if (Number.isFinite(n)) body[field.key] = n;
    }
    body.storePhone = phone.trim() || null;
    save.mutate(body as Partial<Settings>);
  }

  return (
    <Screen>
      <ScreenTitle>Políticas</ScreenTitle>
      <FeedbackMessage message={save.error?.message} />
      {save.isSuccess ? <FeedbackMessage kind="success" message="Políticas salvas." /> : null}
      <ListState
        loading={settings.isLoading}
        error={settings.error}
        isEmpty={false}
        emptyTitle=""
        onRetry={() => settings.refetch()}
      >
        {FIELDS.map((field) => (
          <AppTextField
            key={field.key}
            label={field.label}
            value={values[field.key] ?? ''}
            onChangeText={(text) =>
              setValues((current) => ({ ...current, [field.key]: text.replace(/\D/g, '') }))
            }
            keyboardType="number-pad"
          />
        ))}
        <AppTextField
          label="Telefone da loja (mostrado ao cliente)"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
        />
        <AppButton
          title="Salvar políticas"
          onPress={submit}
          loading={save.isPending}
          loadingLabel="Salvando"
        />
      </ListState>
    </Screen>
  );
}
