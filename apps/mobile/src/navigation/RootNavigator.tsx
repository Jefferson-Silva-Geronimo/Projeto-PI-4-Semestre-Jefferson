import { LoadingIndicator } from '../components/LoadingIndicator';
import { Screen } from '../components/Screen';
import { useAuth } from '../contexts/AuthContext';
import { AuthNavigator } from './AuthNavigator';
import { ClientNavigator } from './ClientNavigator';
import { StaffNavigator } from './StaffNavigator';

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
  return user?.role === 'CLIENTE' ? <ClientNavigator /> : <StaffNavigator />;
}
