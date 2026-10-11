import { queryKeys } from '../queryKeys';
import type {
  Customer,
  CustomerDetail,
  DashboardData,
  Paged,
  StaffAppointment,
  StaffOrder,
  StaffWorkOrder,
} from '../types/api';
import { useApiMutation, useApiQuery } from './useApiQuery';

// Mudanças em OS/agenda/pedidos reaproveitam o mesmo conjunto de chaves da equipe.
const STAFF = ['staff'] as const;

export function useDashboard() {
  return useApiQuery<DashboardData>(
    queryKeys.dashboard,
    async (api) => (await api.get<DashboardData>('/v1/staff/dashboard')).data,
    { staleTime: 0, refetchInterval: 30_000 },
  );
}

export function useAgenda(date: string) {
  return useApiQuery<StaffAppointment[]>(
    queryKeys.agenda(date),
    async (api) =>
      (await api.get<{ data: StaffAppointment[] }>(`/v1/staff/appointments?date=${date}`)).data
        .data,
    { staleTime: 0 },
  );
}

export function useStaffAppointmentStatus() {
  return useApiMutation<
    { id: string; status: 'CONFIRMED' | 'CANCELLED' | 'NO_SHOW'; reason?: string },
    StaffAppointment
  >(
    async (api, { id, ...body }) =>
      (await api.patch<StaffAppointment>(`/v1/staff/appointments/${id}/status`, body)).data,
    { invalidate: [STAFF] },
  );
}

export function useCheckIn() {
  return useApiMutation<
    {
      appointmentId: string;
      odometerKm?: number;
      fuelLevel?: number;
      belongings?: string;
      checkInNotes?: string;
      damages?: { region: string; condition: string; description?: string }[];
    },
    StaffWorkOrder
  >(
    async (api, { appointmentId, ...body }) =>
      (await api.post<StaffWorkOrder>(`/v1/staff/appointments/${appointmentId}/check-in`, body))
        .data,
    { invalidate: [STAFF] },
  );
}

export function useStaffWorkOrders(filters: { status?: string; assignedToId?: string } = {}) {
  const params = new URLSearchParams({ pageSize: '50' });
  if (filters.status) params.set('status', filters.status);
  if (filters.assignedToId) params.set('assignedToId', filters.assignedToId);
  return useApiQuery<StaffWorkOrder[]>(
    queryKeys.staffWorkOrders(Object.fromEntries(params)),
    async (api) =>
      (await api.get<Paged<StaffWorkOrder>>(`/v1/staff/work-orders?${params}`)).data.data,
    { staleTime: 0 },
  );
}

export function useStaffWorkOrder(id: string) {
  return useApiQuery<StaffWorkOrder>(
    queryKeys.staffWorkOrder(id),
    async (api) => (await api.get<StaffWorkOrder>(`/v1/staff/work-orders/${id}`)).data,
    { staleTime: 0, refetchInterval: 20_000 },
  );
}

export type WorkOrderAction = 'start' | 'ready' | 'deliver' | 'cancel' | 'rework';

export function useWorkOrderAction(id: string) {
  return useApiMutation<
    { action: WorkOrderAction; reason?: string; allowBalanceDue?: boolean },
    StaffWorkOrder
  >(
    async (api, body) =>
      (await api.patch<StaffWorkOrder>(`/v1/staff/work-orders/${id}/status`, body)).data,
    { invalidate: [STAFF] },
  );
}

export type NewItem =
  | { kind: 'SERVICE'; serviceId: string; requiresApproval?: boolean }
  | { kind: 'PART'; productId: string; quantity: number; requiresApproval?: boolean }
  | {
      kind: 'FEE';
      description: string;
      unitPriceInCents: number;
      quantity?: number;
      requiresApproval?: boolean;
    }
  | { kind: 'DISCOUNT'; description: string; amountInCents: number; reason: string };

export function useAddWorkOrderItem(id: string) {
  return useApiMutation<NewItem, StaffWorkOrder>(
    async (api, body) =>
      (await api.post<StaffWorkOrder>(`/v1/staff/work-orders/${id}/items`, body)).data,
    { invalidate: [STAFF] },
  );
}

export function useRemoveWorkOrderItem(id: string) {
  return useApiMutation<string, StaffWorkOrder>(
    async (api, itemId) =>
      (await api.delete<StaffWorkOrder>(`/v1/staff/work-orders/${id}/items/${itemId}`)).data,
    { invalidate: [STAFF] },
  );
}

export function useManualApproval(id: string) {
  return useApiMutation<
    { itemId: string; decision: 'APPROVE' | 'REJECT'; channel: 'PHONE' | 'COUNTER'; note: string },
    StaffWorkOrder
  >(
    async (api, { itemId, ...body }) =>
      (
        await api.post<StaffWorkOrder>(
          `/v1/staff/work-orders/${id}/items/${itemId}/approve-manually`,
          body,
        )
      ).data,
    { invalidate: [STAFF] },
  );
}

export function useAddPayment(id: string) {
  return useApiMutation<
    { method: string; amountInCents: number; receivedInCents?: number; note?: string },
    StaffWorkOrder
  >(
    async (api, body) =>
      (await api.post<StaffWorkOrder>(`/v1/staff/work-orders/${id}/payments`, body)).data,
    { invalidate: [STAFF] },
  );
}

export function useAddPhoto(id: string) {
  return useApiMutation<{ stage: string; url: string; caption: string }, StaffWorkOrder>(
    async (api, body) =>
      (await api.post<StaffWorkOrder>(`/v1/staff/work-orders/${id}/photos`, body)).data,
    { invalidate: [STAFF] },
  );
}

export function usePatchWorkOrder(id: string) {
  return useApiMutation<{ assignedToId?: string | null }, StaffWorkOrder>(
    async (api, body) =>
      (await api.patch<StaffWorkOrder>(`/v1/staff/work-orders/${id}`, body)).data,
    { invalidate: [STAFF] },
  );
}

export function useQueue() {
  return useApiQuery<(StaffWorkOrder & { estimatedStartAt: string | null })[]>(
    queryKeys.queue,
    async (api) =>
      (
        await api.get<{ data: (StaffWorkOrder & { estimatedStartAt: string | null })[] }>(
          '/v1/staff/queue',
        )
      ).data.data,
    { staleTime: 0, refetchInterval: 30_000 },
  );
}

export function useWalkIn() {
  return useApiMutation<
    {
      customerId: string;
      vehicleId: string;
      serviceIds: string[];
      notes?: string;
      odometerKm?: number;
    },
    { workOrder: StaffWorkOrder; estimatedStartAt: string; startsImmediately: boolean }
  >(async (api, body) => (await api.post('/v1/staff/walk-ins', body)).data, {
    invalidate: [STAFF],
  });
}

export function useCreateCounterAppointment() {
  return useApiMutation<
    {
      customerId: string;
      vehicleId: string;
      serviceIds: string[];
      startsAt: string;
      source: 'COUNTER' | 'PHONE';
      notes?: string;
    },
    StaffAppointment
  >(async (api, body) => (await api.post<StaffAppointment>('/v1/staff/appointments', body)).data, {
    invalidate: [STAFF],
  });
}

export function useCustomerSearch(q: string) {
  return useApiQuery<Customer[]>(
    queryKeys.customers(q),
    async (api) =>
      (await api.get<Paged<Customer>>(`/v1/staff/customers?q=${encodeURIComponent(q)}&pageSize=30`))
        .data.data,
    { enabled: q.trim().length >= 2 },
  );
}

export function useCustomer(id: string) {
  return useApiQuery<CustomerDetail>(
    queryKeys.customer(id),
    async (api) => (await api.get<CustomerDetail>(`/v1/staff/customers/${id}`)).data,
    { enabled: !!id },
  );
}

export function useCreateGuest() {
  return useApiMutation<{ name: string; phone: string; email?: string }, Customer>(
    async (api, body) => (await api.post<Customer>('/v1/staff/customers', body)).data,
    { invalidate: [STAFF] },
  );
}

export function useAddCustomerVehicle(customerId: string) {
  return useApiMutation<Record<string, unknown>, { id: string }>(
    async (api, body) =>
      (await api.post<{ id: string }>(`/v1/staff/customers/${customerId}/vehicles`, body)).data,
    { invalidate: [STAFF] },
  );
}

export function useStaffOrders(status?: string) {
  return useApiQuery<StaffOrder[]>(
    queryKeys.staffOrders(status ?? 'all'),
    async (api) =>
      (
        await api.get<Paged<StaffOrder>>(
          `/v1/staff/orders?pageSize=50${status ? `&status=${status}` : ''}`,
        )
      ).data.data,
    { staleTime: 0 },
  );
}

export function useStaffOrder(id: string) {
  return useApiQuery<StaffOrder>(
    queryKeys.staffOrder(id),
    async (api) => (await api.get<StaffOrder>(`/v1/staff/orders/${id}`)).data,
    { staleTime: 0 },
  );
}

export function useStaffOrderStatus(id: string) {
  return useApiMutation<
    { status: 'PREPARING' | 'READY_FOR_PICKUP' | 'COMPLETED' | 'CANCELLED'; reason?: string },
    StaffOrder
  >(
    async (api, body) => (await api.patch<StaffOrder>(`/v1/staff/orders/${id}/status`, body)).data,
    {
      invalidate: [STAFF],
    },
  );
}
