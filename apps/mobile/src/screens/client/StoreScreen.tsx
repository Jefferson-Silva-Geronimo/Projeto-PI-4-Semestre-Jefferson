import type { ProductCategory } from '@autocenter/contracts';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ListState } from '../../components/ListState';
import { ProductVisual } from '../../components/ProductVisual';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useProducts, useCart } from '../../hooks/useStore';
import { useVehicles } from '../../hooks/useVehicles';
import { PRODUCT_CATEGORY_LABEL } from '../../i18n/labels';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency } from '../../utils/format';
import { describeVehicle } from '../../components/VehicleCard';

const ALL = 'ALL';
const categoryOptions = [
  { value: ALL, label: 'Todos' },
  ...Object.entries(PRODUCT_CATEGORY_LABEL).map(([value, label]) => ({ value, label })),
];

export function StoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList>>();
  const { colors, sizes } = useTheme();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>(ALL);
  const [vehicleId, setVehicleId] = useState<string>(ALL);

  const vehicles = useVehicles();
  const cart = useCart();
  const products = useProducts({
    search,
    category: category === ALL ? null : (category as ProductCategory),
    vehicleId: vehicleId === ALL ? null : vehicleId,
  });

  const vehicleOptions = [
    { value: ALL, label: 'Todos os produtos' },
    ...(vehicles.data ?? []).map((vehicle) => ({
      value: vehicle.id,
      label: `Serve no ${vehicle.make} ${vehicle.model}`,
    })),
  ];
  const itemCount = cart.data?.itemCount ?? 0;

  return (
    <Screen>
      <ScreenTitle>Loja</ScreenTitle>
      <AppButton
        title={
          itemCount > 0
            ? `Carrinho, ${itemCount} ${itemCount === 1 ? 'item' : 'itens'}`
            : 'Carrinho'
        }
        variant="secondary"
        onPress={() => navigation.navigate('Cart')}
      />
      <AppButton
        title="Meus pedidos"
        variant="secondary"
        onPress={() =>
          navigation.navigate('Tabs', { screen: 'Activity', params: { tab: 'orders' } })
        }
      />
      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
        Retire na loja. Pagamento online pelo Mercado Pago.
      </Text>
      <AppTextField
        label="Buscar produto"
        value={search}
        onChangeText={setSearch}
        returnKeyType="search"
      />
      {vehicleOptions.length > 1 ? (
        <ChoiceChips
          groupLabel="Compatibilidade"
          options={vehicleOptions}
          value={vehicleId}
          onChange={setVehicleId}
        />
      ) : null}
      <ChoiceChips
        groupLabel="Categoria"
        scroll
        options={categoryOptions}
        value={category}
        onChange={setCategory}
      />

      <ListState
        loading={products.isLoading}
        error={products.error}
        isEmpty={(products.data?.length ?? 0) === 0}
        emptyTitle="Nenhum produto encontrado"
        emptyDescription="Tente outra busca ou categoria."
        onRetry={() => products.refetch()}
      >
        {products.data?.map((product) => (
          <Pressable
            key={product.id}
            accessibilityRole="button"
            accessibilityLabel={`${product.name}, ${formatCurrency(product.priceInCents)}${
              product.inStock ? '' : ', sem estoque'
            }`}
            onPress={() => navigation.navigate('ProductDetail', { id: product.id })}
            style={{
              minHeight: sizes.minTouch,
              flexDirection: 'row',
              gap: 12,
              padding: 12,
              borderRadius: sizes.radius,
              borderWidth: 1,
              borderColor: colors.borderControl,
              backgroundColor: colors.surface,
            }}
          >
            <ProductVisual
              category={product.category}
              name={product.name}
              imageUrl={product.imageUrl}
              variant="thumb"
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
                {product.name}
              </Text>
              <Text style={{ color: colors.textPrimary, fontSize: 16 }}>
                {formatCurrency(product.priceInCents)}
              </Text>
              {!product.inStock ? (
                <Text style={{ color: colors.error, fontSize: 14 }}>Sem estoque</Text>
              ) : null}
            </View>
          </Pressable>
        ))}
      </ListState>
      {vehicleId !== ALL && vehicles.data ? (
        <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
          Filtrando para{' '}
          {describeVehicle(vehicles.data.find((v) => v.id === vehicleId) ?? vehicles.data[0]!)}.
        </Text>
      ) : null}
    </Screen>
  );
}
