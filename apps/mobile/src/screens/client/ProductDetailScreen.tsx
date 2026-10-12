import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { Card } from '../../components/Card';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { ProductVisual } from '../../components/ProductVisual';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useAddToCart, useProduct } from '../../hooks/useStore';
import { PRODUCT_CATEGORY_LABEL } from '../../i18n/labels';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency } from '../../utils/format';

export function ProductDetailScreen({
  navigation,
  route,
}: NativeStackScreenProps<ClientStackParamList, 'ProductDetail'>) {
  const { id } = route.params;
  const product = useProduct(id);
  const addToCart = useAddToCart();
  const { colors, sizes } = useTheme();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  if (product.isLoading) {
    return (
      <Screen>
        <LoadingIndicator />
      </Screen>
    );
  }
  if (product.error || !product.data) {
    return (
      <Screen>
        <ErrorState
          message={product.error?.message ?? 'Produto não encontrado.'}
          onRetry={() => product.refetch()}
        />
      </Screen>
    );
  }

  const data = product.data;
  const max = Math.max(1, Math.min(data.available, 99));

  function add() {
    setAdded(false);
    addToCart.mutate({ productId: id, quantity }, { onSuccess: () => setAdded(true) });
  }

  const total = formatCurrency(data.priceInCents * quantity);
  const infoRows: [string, string][] = [
    ['Código', data.sku],
    ['Retirada', 'Na loja, após a confirmação do pedido'],
    ['Pagamento', 'Online pelo aplicativo (Mercado Pago)'],
  ];

  return (
    <Screen>
      <ProductVisual
        category={data.category}
        name={data.name}
        imageUrl={data.imageUrl}
        variant="hero"
      />
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Text style={{ color: colors.textSecondary, fontSize: 14, fontWeight: '600' }}>
          {PRODUCT_CATEGORY_LABEL[data.category]}
          {data.brand ? ` · ${data.brand}` : ''}
        </Text>
        <ScreenTitle align="center">{data.name}</ScreenTitle>
        <Text style={{ color: colors.primary, fontSize: 28, fontWeight: '800' }}>
          {formatCurrency(data.priceInCents)}
        </Text>
        <Text
          style={{
            color: data.inStock ? colors.success : colors.error,
            fontSize: 14,
            fontWeight: '700',
          }}
        >
          {data.inStock
            ? data.available <= 5
              ? `Últimas ${data.available} unidades`
              : 'Em estoque'
            : 'Sem estoque no momento'}
        </Text>
      </View>
      <Card>
        <Text
          accessibilityRole="header"
          style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700' }}
        >
          Sobre o produto
        </Text>
        <Text style={{ color: colors.textPrimary, fontSize: 16, lineHeight: 24 }}>
          {data.description}
        </Text>
      </Card>
      <Card>
        {infoRows.map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', gap: 12, paddingVertical: 4 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 15, width: 96 }}>{label}</Text>
            <Text style={{ color: colors.textPrimary, fontSize: 15, flex: 1 }}>{value}</Text>
          </View>
        ))}
      </Card>

      {data.inStock ? (
        <>
          <View
            accessibilityRole="adjustable"
            accessibilityLabel="Quantidade"
            accessibilityValue={{ text: `${quantity} ${quantity === 1 ? 'unidade' : 'unidades'}` }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'increment')
                setQuantity((q) => Math.min(q + 1, max));
              if (event.nativeEvent.actionName === 'decrement')
                setQuantity((q) => Math.max(q - 1, 1));
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
            }}
          >
            <AppButton
              title="Menos"
              variant="secondary"
              onPress={() => setQuantity((q) => Math.max(q - 1, 1))}
              disabled={quantity <= 1}
            />
            <Text
              style={{
                color: colors.textPrimary,
                fontSize: 20,
                minWidth: sizes.minTouch,
                textAlign: 'center',
              }}
            >
              {quantity}
            </Text>
            <AppButton
              title="Mais"
              variant="secondary"
              onPress={() => setQuantity((q) => Math.min(q + 1, max))}
              disabled={quantity >= max}
            />
          </View>
          <Text style={{ color: colors.textPrimary, fontSize: 16, textAlign: 'center' }}>
            Total: <Text style={{ fontWeight: '800' }}>{total}</Text>
          </Text>
          <FeedbackMessage message={addToCart.error?.message} />
          {added ? (
            <FeedbackMessage
              kind="success"
              message={`${quantity} ${quantity === 1 ? 'unidade adicionada' : 'unidades adicionadas'} ao carrinho.`}
            />
          ) : null}
          <AppButton
            title="Adicionar ao carrinho"
            onPress={add}
            loading={addToCart.isPending}
            loadingLabel="Adicionando"
          />
          <AppButton
            title="Ver carrinho"
            variant="secondary"
            onPress={() => navigation.navigate('Cart')}
          />
        </>
      ) : (
        <FeedbackMessage message="Produto sem estoque no momento." />
      )}
    </Screen>
  );
}
