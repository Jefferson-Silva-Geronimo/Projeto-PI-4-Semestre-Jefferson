import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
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

  return (
    <Screen>
      <ScreenTitle>{data.name}</ScreenTitle>
      {data.imageUrl ? (
        <Image
          source={{ uri: data.imageUrl }}
          accessibilityLabel={`Foto de ${data.name}`}
          style={{ width: '100%', height: 220, borderRadius: 12 }}
          resizeMode="contain"
        />
      ) : null}
      <Text style={{ color: colors.textPrimary, fontSize: 22, fontWeight: '700' }}>
        {formatCurrency(data.priceInCents)}
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
        {PRODUCT_CATEGORY_LABEL[data.category]}
        {data.brand ? ` · ${data.brand}` : ''}
      </Text>
      <Text style={{ color: colors.textPrimary, fontSize: 16 }}>{data.description}</Text>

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
            style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}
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
