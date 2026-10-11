import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { PasswordInput } from '../../components/PasswordInput';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { usePrivacy } from '../../hooks/useProfile';
import { useTheme } from '../../theme/ThemeContext';
import { Alert } from '../../utils/confirmDialog';

export function PrivacyScreen() {
  const privacy = usePrivacy();
  const { colors } = useTheme();

  function confirmDelete() {
    Alert.alert(
      'Excluir conta',
      'Seus dados pessoais serão anonimizados e você não poderá mais entrar. Esta ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir conta', style: 'destructive', onPress: () => privacy.deleteAccount() },
      ],
    );
  }

  return (
    <Screen>
      <ScreenTitle>Privacidade e dados</ScreenTitle>
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
        Você pode baixar uma cópia dos seus dados ou excluir a conta. Valores de serviços e vendas
        são mantidos sem identificação pessoal, por obrigação fiscal.
      </Text>

      <FeedbackMessage message={privacy.exportError} />
      <AppButton
        title="Exportar meus dados"
        onPress={privacy.exportData}
        loading={privacy.exporting}
        loadingLabel="Preparando"
      />

      <FeedbackMessage message={privacy.deleteError} />
      <PasswordInput
        label="Senha para confirmar a exclusão"
        value={privacy.password}
        onChangeText={privacy.setPassword}
        error={privacy.passwordError}
      />
      <AppButton
        title="Excluir minha conta"
        variant="secondary"
        onPress={confirmDelete}
        loading={privacy.deleting}
        loadingLabel="Excluindo"
      />
    </Screen>
  );
}
