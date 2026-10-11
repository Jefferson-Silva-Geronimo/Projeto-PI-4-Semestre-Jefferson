import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useCart, useCheckout, useRemoveCartItem, useUpdateCartItem } from '../../hooks/useStore';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency } from '../../utils/format';

export function CartScreen({ navigation }: NativeStackScreenProps<ClientStackParamList, 'Cart'>) {
  const { colors } = useTheme();
  const cart = useCart();
  const update = useUpdateCartItem();
  const remove = useRemoveCartItem();
  const checkout = useCheckout();

  const blocked = cart.data?.items.some((item) => !item.purchasable) ?? false;

  function pay() {
    checkout.mutate(undefined, {
      onSuccess: (result) => navigation.replace('OrderDetail', { id: result.orderId }),
    });
  }

  return (
    <Screen>
      <ScreenTitle>Carrinho</ScreenTitle>
      <FeedbackMessage
        message={update.error?.message ?? remove.error?.message ?? checkout.error?.message}
      />
      <ListState
        loading={cart.isLoading}
        error={cart.error}
        isEmpty={(cart.data?.items.length ?? 0) === 0}
        emptyTitle="Seu carrinho está vazio"
        emptyDescription="Adicione produtos na loja."
        onRetry={() => cart.refetch()}
      >
        {cart.data?.items.map((item) => (
          <View
            key={item.id}
            style={{
              gap: 8,
              padding: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: item.purchasable ? colors.borderControl : colors.error,
              backgroundColor: colors.surface,
            }}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '600' }}>
              {item.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {formatCurrency(item.unitPriceInCents)} cada · subtotal{' '}
              {formatCurrency(item.subtotalInCents)}
            </Text>
            {!item.purchasable ? (
              <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 14 }}>
                Sem estoque suficiente. Reduza a quantidade ou remova o item.
              </Text>
            ) : null}
            <View
              accessibilityRole="adjustable"
              accessibilityLabel={`Quantidade de ${item.name}`}
              accessibilityValue={{ text: `${item.quantity}` }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(event) => {
                const next =
                  event.nativeEvent.actionName === 'increment'
                    ? item.quantity + 1
                    : item.quantity - 1;
                if (next >= 1 && next <= Math.max(item.available, 1)) {
                  update.mutate({ itemId: item.id, quantity: next });
                }
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
            >
              <AppButton
                title="Menos"
                variant="secondary"
                disabled={item.quantity <= 1}
                onPress={() => update.mutate({ itemId: item.id, quantity: item.quantity - 1 })}
              />
              <Text
                style={{
                  color: colors.textPrimary,
                  fontSize: 18,
                  minWidth: 32,
                  textAlign: 'center',
                }}
              >
                {item.quantity}
              </Text>
              <AppButton
                title="Mais"
                variant="secondary"
                disabled={item.quantity >= item.available}
                onPress={() => update.mutate({ itemId: item.id, quantity: item.quantity + 1 })}
              />
            </View>
            <AppButton
              title="Remover"
              variant="secondary"
              accessibilityHint={`Remove ${item.name} do carrinho`}
              onPress={() => remove.mutate(item.id)}
            />
          </View>
        ))}
        <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '700' }}>
          Total: {formatCurrency(cart.data?.totalInCents ?? 0)}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
          Ao pagar, reservamos os itens por 30 minutos. A retirada é feita na loja.
        </Text>
        <AppButton
          title="Pagar com Mercado Pago"
          onPress={pay}
          disabled={blocked}
          loading={checkout.isPending}
          loadingLabel="Iniciando pagamento"
        />
      </ListState>
    </Screen>
  );
}
