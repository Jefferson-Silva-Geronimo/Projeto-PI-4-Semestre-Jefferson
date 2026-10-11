import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { Card } from '../../components/Card';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ListState } from '../../components/ListState';
import { PasswordInput } from '../../components/PasswordInput';
import { Screen } from '../../components/Screen';
import { Section } from '../../components/Section';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useAuditLog, useSaveStaff, useTeam } from '../../hooks/useAdmin';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatDateTime } from '../../utils/format';

const ROLES = [
  { value: 'ATENDENTE', label: 'Atendente' },
  { value: 'TECNICO', label: 'Técnico' },
  { value: 'ADMIN', label: 'Administrador' },
];
const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.value, r.label]));

/** RF-AUT-08: gestão da equipe (último admin protegido pela API). */
export function TeamScreen({ navigation }: NativeStackScreenProps<StaffStackParamList, 'Team'>) {
  const { colors } = useTheme();
  const team = useTeam();
  const save = useSaveStaff();

  return (
    <Screen>
      <ScreenTitle>Equipe</ScreenTitle>
      <AppButton title="Adicionar pessoa" onPress={() => navigation.navigate('TeamForm', {})} />
      <FeedbackMessage message={save.error?.message} />
      <ListState
        loading={team.isLoading}
        error={team.error}
        isEmpty={(team.data?.length ?? 0) === 0}
        emptyTitle="Ninguém cadastrado"
        onRetry={() => team.refetch()}
      >
        {team.data?.map((member) => (
          <Card
            key={member.id}
            accessibilityLabel={`${member.name}, ${ROLE_LABEL[member.role]}, ${member.active ? 'ativo' : 'inativo'}`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              {member.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {ROLE_LABEL[member.role]} · {member.email} · {member.active ? 'ativo' : 'inativo'}
            </Text>
            <ChoiceChips
              groupLabel={`Papel de ${member.name}`}
              options={ROLES}
              value={member.role}
              onChange={(role) => role !== member.role && save.mutate({ id: member.id, role })}
            />
            <AppButton
              title={member.active ? 'Desativar' : 'Reativar'}
              variant="secondary"
              onPress={() => save.mutate({ id: member.id, active: !member.active })}
            />
          </Card>
        ))}
      </ListState>
    </Screen>
  );
}

export function TeamFormScreen({
  navigation,
}: NativeStackScreenProps<StaffStackParamList, 'TeamForm'>) {
  const save = useSaveStaff();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<string | null>(null);
  const [error, setError] = useState<string>();

  function submit() {
    if (name.trim().length < 2 || !email.includes('@') || password.length < 8 || !role) {
      setError('Informe nome, e-mail, papel e uma senha de pelo menos 8 caracteres.');
      return;
    }
    setError(undefined);
    save.mutate(
      {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        ...(phone.trim() ? { phone } : {}),
      },
      { onSuccess: () => navigation.goBack() },
    );
  }

  return (
    <Screen>
      <ScreenTitle>Nova pessoa da equipe</ScreenTitle>
      <FeedbackMessage message={error ?? save.error?.message} />
      <AppTextField label="Nome completo" value={name} onChangeText={setName} />
      <AppTextField
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <AppTextField
        label="Telefone (opcional)"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />
      <ChoiceChips groupLabel="Papel" options={ROLES} value={role} onChange={setRole} />
      <PasswordInput
        label="Senha inicial"
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        hint="A pessoa pode trocar depois, no perfil."
      />
      <AppButton
        title="Cadastrar"
        onPress={submit}
        loading={save.isPending}
        loadingLabel="Salvando"
      />
    </Screen>
  );
}

const ACTION_LABEL: Record<string, string> = {
  WORK_ORDER_DISCOUNT: 'Desconto na OS',
  DELIVER_WITH_BALANCE: 'Entrega com saldo devedor',
  APPROVAL_REGISTERED_MANUALLY: 'Aprovação por telefone/balcão',
  ROLE_CHANGED: 'Papel alterado',
  STAFF_ACTIVE_CHANGED: 'Acesso ativado/desativado',
  SETTINGS_CHANGED: 'Políticas alteradas',
  PAYMENT_REFUNDED: 'Pagamento estornado',
};

export function AuditLogScreen() {
  const { colors } = useTheme();
  const [entity, setEntity] = useState('');
  const logs = useAuditLog(entity.trim() || undefined);

  return (
    <Screen>
      <ScreenTitle>Auditoria</ScreenTitle>
      <AppTextField
        label="Filtrar por tipo (ex.: WorkOrder, User, Payment)"
        value={entity}
        onChangeText={setEntity}
        autoCapitalize="none"
      />
      <Section title="Registros">
        <ListState
          loading={logs.isLoading}
          error={logs.error}
          isEmpty={(logs.data?.length ?? 0) === 0}
          emptyTitle="Nenhum registro"
          onRetry={() => logs.refetch()}
        >
          {logs.data?.map((log) => (
            <Card
              key={log.id}
              accessibilityLabel={`${ACTION_LABEL[log.action] ?? log.action}, ${formatDateTime(log.createdAt)}${
                log.reason ? `, motivo: ${log.reason}` : ''
              }`}
            >
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                {ACTION_LABEL[log.action] ?? log.action}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                {formatDateTime(log.createdAt)} · {log.entityType}
              </Text>
              {log.reason ? (
                <Text style={{ color: colors.textPrimary, fontSize: 14 }}>
                  Motivo: {log.reason}
                </Text>
              ) : null}
            </Card>
          ))}
        </ListState>
      </Section>
    </Screen>
  );
}
