import type { ServiceCategory } from '@autocenter/contracts';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useServices } from '../../hooks/useCatalog';
import { SERVICE_CATEGORY_LABEL } from '../../i18n/labels';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency } from '../../utils/format';

const ALL = 'ALL';
const categoryOptions = [
  { value: ALL, label: 'Todos' },
  ...Object.entries(SERVICE_CATEGORY_LABEL).map(([value, label]) => ({ value, label })),
];

export function ServicesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList>>();
  const { colors, sizes } = useTheme();
  const [category, setCategory] = useState<string>(ALL);
  const [search, setSearch] = useState('');
  const services = useServices({
    category: category === ALL ? null : (category as ServiceCategory),
    search,
  });

  return (
    <Screen>
      <ScreenTitle>Serviços</ScreenTitle>
      <AppTextField
        label="Buscar serviço"
        value={search}
        onChangeText={setSearch}
        returnKeyType="search"
      />
      <ChoiceChips
        groupLabel="Categoria"
        scroll
        options={categoryOptions}
        value={category}
        onChange={setCategory}
      />
      <ListState
        loading={services.isLoading}
        error={services.error}
        isEmpty={(services.data?.length ?? 0) === 0}
        emptyTitle="Nenhum serviço encontrado"
        emptyDescription="Tente outra categoria ou outro termo de busca."
        onRetry={() => services.refetch()}
      >
        {services.data?.map((service) => (
          <Pressable
            key={service.id}
            accessibilityRole="button"
            accessibilityLabel={`${service.name}${
              service.priceFromInCents !== null
                ? `, a partir de ${formatCurrency(service.priceFromInCents)}`
                : ''
            }`}
            onPress={() => navigation.navigate('ServiceDetail', { id: service.id })}
            style={{
              minHeight: sizes.minTouch,
              padding: 16,
              gap: 4,
              borderRadius: sizes.radius,
              borderWidth: 1,
              borderColor: colors.borderControl,
              backgroundColor: colors.surface,
            }}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
              {service.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 16 }}>{service.description}</Text>
            {service.priceFromInCents !== null ? (
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                A partir de {formatCurrency(service.priceFromInCents)}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </ListState>
    </Screen>
  );
}
