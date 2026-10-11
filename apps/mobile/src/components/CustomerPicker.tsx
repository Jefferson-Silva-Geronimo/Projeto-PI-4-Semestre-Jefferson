import { useState } from 'react';
import { Text, View } from 'react-native';
import { useCustomerSearch } from '../hooks/useStaff';
import { useTheme } from '../theme/ThemeContext';
import type { Customer } from '../types/api';
import { AppTextField } from './AppTextField';
import { Card } from './Card';
import { ListState } from './ListState';

interface CustomerPickerProps {
  selected: Customer | null;
  onSelect: (customer: Customer) => void;
}

/** Busca por nome, telefone ou placa; o cliente escolhido fica destacado em texto. */
export function CustomerPicker({ selected, onSelect }: CustomerPickerProps) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const results = useCustomerSearch(query);

  return (
    <View style={{ gap: 8 }}>
      <AppTextField
        label="Buscar cliente"
        hint="Nome, telefone ou placa"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
      />
      {selected ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.success, fontSize: 16 }}>
          Cliente selecionado: {selected.name}
        </Text>
      ) : null}
      {query.trim().length >= 2 ? (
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
              highlight={selected?.id === customer.id}
              onPress={() => onSelect(customer)}
              accessibilityLabel={`${customer.name}${customer.phone ? `, ${customer.phone}` : ''}${
                selected?.id === customer.id ? ', selecionado' : ''
              }`}
            >
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                {customer.name}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                {customer.phone ?? 'Sem telefone'}
                {customer.isGuest ? ' · cadastro de balcão' : ''}
              </Text>
            </Card>
          ))}
        </ListState>
      ) : null}
    </View>
  );
}
