import { useAppointments } from './useAppointments';
import { useOrders } from './useStore';
import { useWorkOrders } from './useWorkOrders';

export type ActivityTab = 'appointments' | 'workOrders' | 'orders';

/** Agrupa as três listas da aba Atividades. */
export function useActivity() {
  return {
    appointments: useAppointments('all'),
    workOrders: useWorkOrders(),
    orders: useOrders(),
  };
}
