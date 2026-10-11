import { NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import './src/setupZod';
import { AuthProvider } from './src/contexts/AuthContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { createQueryClient, queryPersister } from './src/queryClient';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';

const linking: LinkingOptions<Record<string, object | undefined>> = {
  prefixes: [Linking.createURL('/'), 'autocenter://'],
  config: {
    screens: {
      ResetPassword: 'reset-password',
    },
  },
};

function Themed() {
  const { name } = useTheme();
  return (
    <>
      <StatusBar style={name === 'light' ? 'dark' : 'light'} />
      <NavigationContainer linking={linking}>
        <RootNavigator />
      </NavigationContainer>
    </>
  );
}

export default function App() {
  const [queryClient] = useState(createQueryClient);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister: queryPersister, maxAge: 24 * 60 * 60 * 1000 }}
        >
          <AuthProvider>
            <Themed />
          </AuthProvider>
        </PersistQueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
