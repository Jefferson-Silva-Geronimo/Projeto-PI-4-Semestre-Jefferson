import { Alert as NativeAlert, Platform, type AlertButton } from 'react-native';

/**
 * `Alert.alert` não faz nada no React Native Web. Este shim mantém a mesma assinatura: no
 * celular delega ao Alert nativo; na web usa `window.confirm`, executando o botão de ação (o
 * que não é `cancel`) quando o usuário confirma.
 */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]): void {
    if (Platform.OS !== 'web') {
      NativeAlert.alert(title, message, buttons);
      return;
    }

    const text = message ? `${title}\n\n${message}` : title;
    const cancel = buttons?.find((button) => button.style === 'cancel');
    const action = buttons?.find((button) => button.style !== 'cancel');

    if (!action) {
      window.alert(text);
      return;
    }
    if (window.confirm(text)) action.onPress?.();
    else cancel?.onPress?.();
  },
};
