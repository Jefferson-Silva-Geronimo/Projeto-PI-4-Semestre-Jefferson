import type { ServiceCategory, VehicleCategory } from '@autocenter/contracts';
import { queryKeys } from '../queryKeys';
import type { Paged, ServiceSummary } from '../types/api';
import { useApiQuery } from './useApiQuery';

export interface ServiceFilters {
  category?: ServiceCategory | null;
  vehicleCategory?: VehicleCategory | null;
  search?: string;
}

export function useServices(filters: ServiceFilters = {}, options: { enabled?: boolean } = {}) {
  const params = new URLSearchParams({ pageSize: '100' });
  if (filters.category) params.set('category', filters.category);
  if (filters.vehicleCategory) params.set('vehicleCategory', filters.vehicleCategory);
  if (filters.search?.trim()) params.set('search', filters.search.trim());

  return useApiQuery<ServiceSummary[]>(
    queryKeys.services(Object.fromEntries(params)),
    async (api) => (await api.get<Paged<ServiceSummary>>(`/v1/services?${params}`)).data.data,
    options,
  );
}

export function useService(id: string, vehicleCategory?: VehicleCategory) {
  return useApiQuery<ServiceSummary>(queryKeys.service(id, vehicleCategory), async (api) => {
    const query = vehicleCategory ? `?vehicleCategory=${vehicleCategory}` : '';
    return (await api.get<ServiceSummary>(`/v1/services/${id}${query}`)).data;
  });
}
