import type { ProductCategory } from '@autocenter/contracts';
import * as WebBrowser from 'expo-web-browser';
import { queryKeys } from '../queryKeys';
import type { Cart, Order, Paged, Product } from '../types/api';
import { useApiMutation, useApiQuery } from './useApiQuery';

export interface ProductFilters {
  search?: string;
  category?: ProductCategory | null;
  vehicleId?: string | null;
}

export function useProducts(filters: ProductFilters = {}) {
  const params = new URLSearchParams({ pageSize: '100' });
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.category) params.set('category', filters.category);
  if (filters.vehicleId) params.set('vehicleId', filters.vehicleId);

  return useApiQuery<Product[]>(
    queryKeys.products(Object.fromEntries(params)),
    async (api) => (await api.get<Paged<Product>>(`/v1/products?${params}`)).data.data,
  );
}

export function useProduct(id: string) {
  return useApiQuery<Product>(
    queryKeys.product(id),
    async (api) => (await api.get<Product>(`/v1/products/${id}`)).data,
  );
}

export function useCart() {
  return useApiQuery<Cart>(queryKeys.cart, async (api) => (await api.get<Cart>('/v1/cart')).data, {
    staleTime: 0,
  });
}

export function useAddToCart() {
  return useApiMutation<{ productId: string; quantity: number }, Cart>(
    async (api, input) => (await api.post<Cart>('/v1/cart/items', input)).data,
    { invalidate: [queryKeys.cart] },
  );
}

export function useUpdateCartItem() {
  return useApiMutation<{ itemId: string; quantity: number }, Cart>(
    async (api, input) =>
      (await api.patch<Cart>(`/v1/cart/items/${input.itemId}`, { quantity: input.quantity })).data,
    { invalidate: [queryKeys.cart] },
  );
}

export function useRemoveCartItem() {
  return useApiMutation<string, Cart>(
    async (api, itemId) => (await api.delete<Cart>(`/v1/cart/items/${itemId}`)).data,
    { invalidate: [queryKeys.cart] },
  );
}

export interface CheckoutResult {
  orderId: string;
  initPoint: string;
  expiresAt: string;
  totalInCents: number;
}

/** Cria o pedido (reserva o estoque) e abre o Checkout Pro no navegador do sistema. */
export function useCheckout() {
  return useApiMutation<void, CheckoutResult>(
    async (api) => {
      const result = (await api.post<CheckoutResult>('/v1/payments/checkout')).data;
      await WebBrowser.openBrowserAsync(result.initPoint);
      return result;
    },
    { invalidate: [queryKeys.cart, queryKeys.orders, queryKeys.products({})] },
  );
}

export function useOrders() {
  return useApiQuery<Order[]>(
    queryKeys.orders,
    async (api) => (await api.get<Paged<Order>>('/v1/orders?pageSize=50')).data.data,
  );
}

export function useOrder(id: string, focused = true) {
  return useApiQuery<Order>(
    queryKeys.order(id),
    async (api) => (await api.get<Order>(`/v1/orders/${id}`)).data,
    { staleTime: 0, refetchInterval: focused ? 10_000 : false },
  );
}

export function useRetryPayment(orderId: string) {
  return useApiMutation<void, { initPoint: string }>(
    async (api) => {
      const result = (await api.post<{ initPoint: string }>(`/v1/payments/orders/${orderId}/retry`))
        .data;
      await WebBrowser.openBrowserAsync(result.initPoint);
      return result;
    },
    { invalidate: [queryKeys.order(orderId), queryKeys.orders] },
  );
}

export function useCancelOrder(orderId: string) {
  return useApiMutation<void, Order>(
    async (api) => (await api.patch<Order>(`/v1/orders/${orderId}/cancel`)).data,
    { invalidate: [queryKeys.order(orderId), queryKeys.orders, queryKeys.products({})] },
  );
}
