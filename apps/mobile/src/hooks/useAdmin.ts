import type { Settings } from '@autocenter/contracts';
import { queryKeys } from '../queryKeys';
import type {
  AdminProduct,
  AdminService,
  AuditLogRow,
  Bay,
  BusinessHourRow,
  Paged,
  ScheduleExceptionRow,
  StaffMember,
} from '../types/api';
import { useApiMutation, useApiQuery } from './useApiQuery';

const ADMIN = ['admin'] as const;

// ----- Serviços -----
export function useAdminServices() {
  return useApiQuery<AdminService[]>(
    queryKeys.adminServices,
    async (api) =>
      (await api.get<Paged<AdminService>>('/v1/admin/services?pageSize=100')).data.data,
    { staleTime: 0 },
  );
}

export function useAdminService(id?: string) {
  return useApiQuery<AdminService>(
    ['admin', 'service', id],
    async (api) => (await api.get<AdminService>(`/v1/admin/services/${id}`)).data,
    { enabled: !!id, staleTime: 0 },
  );
}

export interface ServicePayload {
  name: string;
  description: string;
  includes: string[];
  category: string;
  bayType: string;
  warrantyDays: number;
  imageUrl?: string | null;
  prices: { vehicleCategory: string; priceInCents: number; durationMinutes: number }[];
}

export function useSaveService(id?: string) {
  return useApiMutation<ServicePayload, AdminService>(
    async (api, { prices, ...rest }) => {
      if (!id)
        return (await api.post<AdminService>('/v1/admin/services', { ...rest, prices })).data;
      await api.patch(`/v1/admin/services/${id}`, rest);
      return (await api.put<AdminService>(`/v1/admin/services/${id}/prices`, { prices })).data;
    },
    { invalidate: [ADMIN, ['services']] },
  );
}

export function useToggleService() {
  return useApiMutation<{ id: string; active: boolean }, AdminService>(
    async (api, { id, active }) =>
      (await api.patch<AdminService>(`/v1/admin/services/${id}/status`, { active })).data,
    { invalidate: [ADMIN, ['services']] },
  );
}

// ----- Produtos e estoque -----
export function useAdminProducts(search = '') {
  const params = new URLSearchParams({ pageSize: '100' });
  if (search.trim()) params.set('search', search.trim());
  return useApiQuery<AdminProduct[]>(
    queryKeys.adminProducts(Object.fromEntries(params)),
    async (api) => (await api.get<Paged<AdminProduct>>(`/v1/admin/products?${params}`)).data.data,
    { staleTime: 0 },
  );
}

export function useAdminProduct(id?: string) {
  return useApiQuery<
    AdminProduct & {
      fitments: {
        make: string;
        model: string | null;
        yearFrom: number | null;
        yearTo: number | null;
      }[];
    }
  >(['admin', 'product', id], async (api) => (await api.get(`/v1/admin/products/${id}`)).data, {
    enabled: !!id,
    staleTime: 0,
  });
}

export function useSaveProduct(id?: string) {
  return useApiMutation<Record<string, unknown>, AdminProduct>(
    async (api, body) =>
      (id
        ? await api.patch<AdminProduct>(`/v1/admin/products/${id}`, body)
        : await api.post<AdminProduct>('/v1/admin/products', body)
      ).data,
    { invalidate: [ADMIN, ['products']] },
  );
}

export function useToggleProduct() {
  return useApiMutation<{ id: string; active: boolean }, AdminProduct>(
    async (api, { id, active }) =>
      (await api.patch<AdminProduct>(`/v1/admin/products/${id}/status`, { active })).data,
    { invalidate: [ADMIN, ['products']] },
  );
}

export function useStockMovements(id: string) {
  return useApiQuery<
    Paged<{
      id: string;
      delta: number;
      balanceAfter: number;
      reason: string;
      note: string | null;
      createdAt: string;
    }>
  >(
    ['admin', 'movements', id],
    async (api) => (await api.get(`/v1/admin/products/${id}/movements?pageSize=20`)).data,
  );
}

export function useAdjustStock(id: string) {
  return useApiMutation<
    { reason: 'PURCHASE' | 'ADJUSTMENT' | 'LOSS'; quantity: number; note: string },
    AdminProduct
  >(
    async (api, body) =>
      (await api.post<AdminProduct>(`/v1/admin/products/${id}/stock`, body)).data,
    { invalidate: [ADMIN, ['products']] },
  );
}

// ----- Agenda -----
export function useBays() {
  return useApiQuery<Bay[]>(
    queryKeys.bays,
    async (api) => (await api.get<{ data: Bay[] }>('/v1/admin/bays')).data.data,
    { staleTime: 0 },
  );
}

export function useSaveBay() {
  return useApiMutation<
    { id?: string; name?: string; type?: string; active?: boolean; sortOrder?: number },
    Bay
  >(
    async (api, { id, ...body }) =>
      (id
        ? await api.patch<Bay>(`/v1/admin/bays/${id}`, body)
        : await api.post<Bay>('/v1/admin/bays', body)
      ).data,
    { invalidate: [ADMIN] },
  );
}

export function useBusinessHours() {
  return useApiQuery<BusinessHourRow[]>(
    queryKeys.businessHours,
    async (api) =>
      (await api.get<{ data: BusinessHourRow[] }>('/v1/admin/business-hours')).data.data,
    { staleTime: 0 },
  );
}

export function useSaveBusinessHours() {
  return useApiMutation<BusinessHourRow[], BusinessHourRow[]>(
    async (api, hours) =>
      (await api.put<{ data: BusinessHourRow[] }>('/v1/admin/business-hours', { hours })).data.data,
    { invalidate: [ADMIN] },
  );
}

export function useExceptions() {
  return useApiQuery<ScheduleExceptionRow[]>(
    queryKeys.exceptions,
    async (api) =>
      (await api.get<{ data: ScheduleExceptionRow[] }>('/v1/admin/schedule-exceptions')).data.data,
    { staleTime: 0 },
  );
}

export function useCreateException() {
  return useApiMutation<
    {
      date: string;
      reason: string;
      closed: boolean;
      opensAt?: string;
      closesAt?: string;
      bayId?: string;
    },
    ScheduleExceptionRow
  >(
    async (api, body) =>
      (await api.post<ScheduleExceptionRow>('/v1/admin/schedule-exceptions', body)).data,
    { invalidate: [ADMIN] },
  );
}

export function useDeleteException() {
  return useApiMutation<string, void>(
    async (api, id) => {
      await api.delete(`/v1/admin/schedule-exceptions/${id}`);
    },
    { invalidate: [ADMIN] },
  );
}

export function useSettings() {
  return useApiQuery<Settings>(
    queryKeys.settings,
    async (api) => (await api.get<Settings>('/v1/admin/settings')).data,
    { staleTime: 0 },
  );
}

export function useSaveSettings() {
  return useApiMutation<Partial<Settings>, Settings>(
    async (api, body) => (await api.put<Settings>('/v1/admin/settings', body)).data,
    { invalidate: [ADMIN] },
  );
}

// ----- Equipe e auditoria -----
export function useTeam() {
  return useApiQuery<StaffMember[]>(
    queryKeys.team,
    async (api) => (await api.get<Paged<StaffMember>>('/v1/admin/staff?pageSize=100')).data.data,
    { staleTime: 0 },
  );
}

export function useSaveStaff() {
  return useApiMutation<
    {
      id?: string;
      name?: string;
      email?: string;
      password?: string;
      role?: string;
      active?: boolean;
      phone?: string;
    },
    StaffMember
  >(
    async (api, { id, ...body }) =>
      (id
        ? await api.patch<StaffMember>(`/v1/admin/staff/${id}`, body)
        : await api.post<StaffMember>('/v1/admin/staff', body)
      ).data,
    { invalidate: [ADMIN] },
  );
}

export function useAuditLog(entityType?: string) {
  const params = new URLSearchParams({ pageSize: '50' });
  if (entityType) params.set('entityType', entityType);
  return useApiQuery<AuditLogRow[]>(
    queryKeys.audit(Object.fromEntries(params)),
    async (api) => (await api.get<Paged<AuditLogRow>>(`/v1/admin/audit-logs?${params}`)).data.data,
    { staleTime: 0 },
  );
}
