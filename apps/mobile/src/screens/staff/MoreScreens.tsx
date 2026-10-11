import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { ChoiceChips } from '../../components/ChoiceChips';
import { MenuGroup, MenuItem } from '../../components/MenuItem';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { Section } from '../../components/Section';
import { useAuth } from '../../contexts/AuthContext';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme, useThemePreference, type ThemePreference } from '../../theme/ThemeContext';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'highContrast', label: 'Alto contraste' },
];

const ROLE_LABEL = { ADMIN: 'Administrador', ATENDENTE: 'Atendente', TECNICO: 'Técnico' } as const;

type Nav = NativeStackNavigationProp<StaffStackParamList>;

/** Menu "Mais": atalhos agrupados por papel, aparência e sair. */
export function MoreScreen() {
  const navigation = useNavigation<Nav>();
  const { user, signOut } = useAuth();
  const { colors } = useTheme();
  const { preference, setPreference } = useThemePreference();
  const isAdmin = user?.role === 'ADMIN';
  const isTech = user?.role === 'TECNICO';
  const role = user?.role as keyof typeof ROLE_LABEL | undefined;

  return (
    <Screen>
      <ScreenTitle>Mais</ScreenTitle>

      <View
        accessible
        accessibilityLabel={`${user?.name}, ${role ? ROLE_LABEL[role] : ''}`}
        style={{ gap: 2, padding: 16, borderRadius: 14, backgroundColor: colors.surfaceAlt }}
      >
        <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>
          {user?.name}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 15 }}>
          {role ? ROLE_LABEL[role] : ''}
        </Text>
      </View>

      {!isTech ? (
        <Section title="Atendimento">
          <MenuGroup>
            <MenuItem title="Clientes" onPress={() => navigation.navigate('Customers')} />
            <MenuItem title="Pedidos da loja" onPress={() => navigation.navigate('StaffOrders')} />
          </MenuGroup>
        </Section>
      ) : null}

      {isAdmin ? (
        <Section title="Administração">
          <MenuGroup>
            <MenuItem title="Equipe" onPress={() => navigation.navigate('Team')} />
            <MenuItem title="Boxes" onPress={() => navigation.navigate('Bays')} />
            <MenuItem
              title="Horários de funcionamento"
              onPress={() => navigation.navigate('BusinessHours')}
            />
            <MenuItem title="Datas fechadas" onPress={() => navigation.navigate('Exceptions')} />
            <MenuItem title="Políticas" onPress={() => navigation.navigate('Policies')} />
            <MenuItem title="Relatórios" onPress={() => navigation.navigate('Reports')} />
            <MenuItem title="Auditoria" onPress={() => navigation.navigate('AuditLog')} />
          </MenuGroup>
        </Section>
      ) : null}

      <MenuGroup>
        <MenuItem title="Notificações" onPress={() => navigation.navigate('Notifications')} />
        <MenuItem title="Termos e privacidade" onPress={() => navigation.navigate('Terms')} />
      </MenuGroup>

      <Section title="Aparência">
        <ChoiceChips
          groupLabel="Tema do aplicativo"
          options={THEME_OPTIONS}
          value={preference}
          onChange={setPreference}
        />
      </Section>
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
      <MenuGroup>
        <MenuItem
          title="Serviços e preços"
          description="Matriz de preço e duração por categoria"
          onPress={() => navigation.navigate('AdminServices')}
        />
        <MenuItem
          title="Produtos e estoque"
          description="Preços, estoque mínimo e movimentações"
          onPress={() => navigation.navigate('AdminProducts')}
        />
      </MenuGroup>
    </Screen>
  );
}
