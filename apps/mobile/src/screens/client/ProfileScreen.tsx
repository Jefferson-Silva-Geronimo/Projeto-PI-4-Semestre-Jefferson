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
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme, useThemePreference, type ThemePreference } from '../../theme/ThemeContext';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'highContrast', label: 'Alto contraste' },
];

export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList>>();
  const { user, signOut } = useAuth();
  const { colors } = useTheme();
  const { preference, setPreference } = useThemePreference();

  return (
    <Screen>
      <ScreenTitle>Perfil</ScreenTitle>

      <View
        accessible
        accessibilityLabel={`${user?.name}, ${user?.email}${user?.phone ? `, ${user.phone}` : ''}`}
        style={{
          gap: 2,
          padding: 16,
          borderRadius: 14,
          backgroundColor: colors.surfaceAlt,
        }}
      >
        <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>
          {user?.name}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 15 }}>{user?.email}</Text>
        {user?.phone ? (
          <Text style={{ color: colors.textSecondary, fontSize: 15 }}>{user.phone}</Text>
        ) : null}
      </View>

      <MenuGroup>
        <MenuItem title="Editar perfil" onPress={() => navigation.navigate('EditProfile')} />
        <MenuItem title="Meus veículos" onPress={() => navigation.navigate('Vehicles')} />
        <MenuItem
          title="Lembretes de manutenção"
          onPress={() => navigation.navigate('Reminders')}
        />
        <MenuItem title="Notificações" onPress={() => navigation.navigate('Notifications')} />
      </MenuGroup>

      <MenuGroup>
        <MenuItem title="Privacidade e dados" onPress={() => navigation.navigate('Privacy')} />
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
