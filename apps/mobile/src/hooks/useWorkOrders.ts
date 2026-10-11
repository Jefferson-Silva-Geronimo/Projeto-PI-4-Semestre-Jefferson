import { queryKeys } from '../queryKeys';
import type { Paged, WorkOrder } from '../types/api';
import { useApiMutation, useApiQuery } from './useApiQuery';

export function useWorkOrders() {
  return useApiQuery<WorkOrder[]>(
    queryKeys.workOrders,
    async (api) => (await api.get<Paged<WorkOrder>>('/v1/work-orders?pageSize=50')).data.data,
  );
}

/**
 * Acompanhamento da OS: atualiza a cada 20 s enquanto a tela está em foco e a OS não terminou
 * (RF-OS-07). Push complementa na fase 5.
 */
export function useWorkOrder(id: string, focused = true) {
  return useApiQuery<WorkOrder>(
    queryKeys.workOrder(id),
    async (api) => (await api.get<WorkOrder>(`/v1/work-orders/${id}`)).data,
    { refetchInterval: focused ? 20_000 : false, staleTime: 0 },
  );
}

export function useApproval(workOrderId: string) {
  return useApiMutation<{ itemId: string; decision: 'APPROVE' | 'REJECT' }, WorkOrder>(
    async (api, input) =>
      (
        await api.post<WorkOrder>(`/v1/work-orders/${workOrderId}/items/${input.itemId}/approval`, {
          decision: input.decision,
        })
      ).data,
    { invalidate: [queryKeys.workOrders, queryKeys.workOrder(workOrderId)] },
  );
}
