import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { ChoiceChips } from '../../components/ChoiceChips';
import { LinkButton } from '../../components/LinkButton';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useAuth } from '../../contexts/AuthContext';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme, useThemePreference, type ThemePreference } from '../../theme/ThemeContext';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'highContrast', label: 'Alto contraste' },
];

type Nav = NativeStackNavigationProp<StaffStackParamList>;

/** Menu "Mais": atalhos por papel, aparência e sair. */
export function MoreScreen() {
  const navigation = useNavigation<Nav>();
  const { user, signOut } = useAuth();
  const { colors } = useTheme();
  const { preference, setPreference } = useThemePreference();
  const isAdmin = user?.role === 'ADMIN';
  const isTech = user?.role === 'TECNICO';

  return (
    <Screen>
      <ScreenTitle>Mais</ScreenTitle>
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
        {user?.name}
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
        {user?.role === 'ADMIN'
          ? 'Administrador'
          : user?.role === 'ATENDENTE'
            ? 'Atendente'
            : 'Técnico'}
      </Text>

      {!isTech ? (
        <>
          <LinkButton title="Clientes" onPress={() => navigation.navigate('Customers')} />
          <LinkButton title="Pedidos da loja" onPress={() => navigation.navigate('StaffOrders')} />
        </>
      ) : null}
      <LinkButton title="Notificações" onPress={() => navigation.navigate('Notifications')} />
      {isAdmin ? (
        <>
          <LinkButton title="Equipe" onPress={() => navigation.navigate('Team')} />
          <LinkButton title="Boxes" onPress={() => navigation.navigate('Bays')} />
          <LinkButton
            title="Horários de funcionamento"
            onPress={() => navigation.navigate('BusinessHours')}
          />
          <LinkButton title="Datas fechadas" onPress={() => navigation.navigate('Exceptions')} />
          <LinkButton title="Políticas" onPress={() => navigation.navigate('Policies')} />
          <LinkButton title="Relatórios" onPress={() => navigation.navigate('Reports')} />
          <LinkButton title="Auditoria" onPress={() => navigation.navigate('AuditLog')} />
        </>
      ) : null}
      <LinkButton title="Termos e privacidade" onPress={() => navigation.navigate('Terms')} />

      <ChoiceChips
        groupLabel="Aparência"
        options={THEME_OPTIONS}
        value={preference}
        onChange={setPreference}
      />
      <AppButton title="Sair" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

/** Aba "Catálogo" do administrador. */
export function CatalogScreen() {
  const navigation = useNavigation<Nav>();
  return (
    <Screen>
      <ScreenTitle>Catálogo</ScreenTitle>
      <AppButton title="Serviços e preços" onPress={() => navigation.navigate('AdminServices')} />
      <AppButton title="Produtos e estoque" onPress={() => navigation.navigate('AdminProducts')} />
    </Screen>
  );
}
