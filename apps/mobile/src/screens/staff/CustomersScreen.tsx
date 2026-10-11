import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { Card } from '../../components/Card';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useCustomerSearch } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { maskPlate } from '../../utils/plate';

export function CustomersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StaffStackParamList>>();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const results = useCustomerSearch(query);

  return (
    <Screen>
      <ScreenTitle>Clientes</ScreenTitle>
      <AppButton
        title="Cadastrar cliente de balcão"
        onPress={() => navigation.navigate('NewCustomer')}
      />
      <AppTextField
        label="Buscar por nome, telefone ou placa"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
      />
      {query.trim().length < 2 ? (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          Digite ao menos 2 caracteres para buscar.
        </Text>
      ) : (
        <ListState
          loading={results.isLoading}
          error={results.error}
          isEmpty={(results.data?.length ?? 0) === 0}
          emptyTitle="Nenhum cliente encontrado"
          onRetry={() => results.refetch()}
        >
          {results.data?.map((customer) => (
            <Card
              key={customer.id}
              onPress={() => navigation.navigate('CustomerDetail', { id: customer.id })}
              accessibilityLabel={`${customer.name}${customer.phone ? `, ${customer.phone}` : ''}`}
            >
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                {customer.name}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                {customer.phone ?? 'Sem telefone'}
                {customer.vehicles.length > 0
                  ? ` · ${customer.vehicles.map((v) => maskPlate(v.plate)).join(', ')}`
                  : ''}
              </Text>
            </Card>
          ))}
        </ListState>
      )}
    </Screen>
  );
}
