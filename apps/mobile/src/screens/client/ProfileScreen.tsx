import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { ChoiceChips } from '../../components/ChoiceChips';
import { LinkButton } from '../../components/LinkButton';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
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
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
        {user?.name}
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>{user?.email}</Text>
      {user?.phone ? (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>{user.phone}</Text>
      ) : null}

      <LinkButton title="Editar perfil" onPress={() => navigation.navigate('EditProfile')} />
      <LinkButton title="Meus veículos" onPress={() => navigation.navigate('Vehicles')} />
      <LinkButton
        title="Lembretes de manutenção"
        onPress={() => navigation.navigate('Reminders')}
      />
      <LinkButton title="Notificações" onPress={() => navigation.navigate('Notifications')} />
      <LinkButton title="Privacidade e dados" onPress={() => navigation.navigate('Privacy')} />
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
