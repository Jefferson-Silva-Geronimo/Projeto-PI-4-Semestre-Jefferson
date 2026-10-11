import { Platform } from 'react-native';

/**
 * URL base da API. Defina `EXPO_PUBLIC_API_URL` para outro ambiente; o padrão aponta para a API
 * local (no emulador Android o host da máquina é 10.0.2.2).
 */
export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:3333' : 'http://localhost:3333');

export const APP_ENV: string = process.env.EXPO_PUBLIC_APP_ENV ?? 'development';
