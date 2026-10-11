import type { AuthUser } from '@autocenter/contracts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface AuthStorage {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'autocenter.session';

/** Tokens no Keychain/Keystore; no web (sem SecureStore) cai para AsyncStorage. */
export const authStorage: AuthStorage = {
  async load() {
    try {
      const raw =
        Platform.OS === 'web'
          ? await AsyncStorage.getItem(KEY)
          : await SecureStore.getItemAsync(KEY);
      return raw ? (JSON.parse(raw) as StoredSession) : null;
    } catch {
      return null;
    }
  },
  async save(session) {
    const raw = JSON.stringify(session);
    if (Platform.OS === 'web') await AsyncStorage.setItem(KEY, raw);
    else await SecureStore.setItemAsync(KEY, raw);
  },
  async clear() {
    try {
      if (Platform.OS === 'web') await AsyncStorage.removeItem(KEY);
      else await SecureStore.deleteItemAsync(KEY);
    } catch {
      // Nada a limpar.
    }
  },
};

/** Implementação em memória para testes. */
export function createMemoryStorage(initial: StoredSession | null = null): AuthStorage {
  let current = initial;
  return {
    load: async () => current,
    save: async (session) => {
      current = session;
    },
    clear: async () => {
      current = null;
    },
  };
}
