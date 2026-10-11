import { Text } from 'react-native';
import { AppButton } from '../components/AppButton';
import { LoadingIndicator } from '../components/LoadingIndicator';
import { Screen } from '../components/Screen';
import { ScreenTitle } from '../components/ScreenTitle';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { AuthNavigator } from './AuthNavigator';
import { ClientNavigator } from './ClientNavigator';

/** Provisório: a equipe ganha o navegador próprio nas próximas etapas. */
function StaffPlaceholder() {
  const { user, signOut } = useAuth();
  const { colors } = useTheme();
  return (
    <Screen>
      <ScreenTitle>{`Olá, ${user?.name ?? ''}`}</ScreenTitle>
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
        Sessão iniciada como {user?.role}.
      </Text>
      <AppButton title="Sair" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

/** Escolhe o navegador pelo estado da sessão e pelo papel do usuário. */
export function RootNavigator() {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return (
      <Screen scroll={false}>
        <LoadingIndicator label="Abrindo o aplicativo" />
      </Screen>
    );
  }
  if (status === 'signedOut') return <AuthNavigator />;
  return user?.role === 'CLIENTE' ? <ClientNavigator /> : <StaffPlaceholder />;
}
