import { AppError } from './errors/AppError.js';

export type AppointmentState =
  'SCHEDULED' | 'CONFIRMED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export type WorkOrderState =
  'OPEN' | 'AWAITING_APPROVAL' | 'IN_PROGRESS' | 'READY' | 'DELIVERED' | 'CANCELLED';

export type OrderState =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export type PaymentState = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'REFUNDED';

// B4: transição fora da tabela = 409 INVALID_*_TRANSITION.
export const appointmentTransitions: Record<AppointmentState, AppointmentState[]> = {
  SCHEDULED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['IN_PROGRESS', 'CANCELLED'],
  // CANCELLED em andamento: necessário quando a OS é cancelada depois de iniciada (ADR 0004).
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export const workOrderTransitions: Record<WorkOrderState, WorkOrderState[]> = {
  OPEN: ['AWAITING_APPROVAL', 'IN_PROGRESS', 'CANCELLED'],
  AWAITING_APPROVAL: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['AWAITING_APPROVAL', 'READY', 'CANCELLED'],
  READY: ['DELIVERED', 'IN_PROGRESS'],
  DELIVERED: [],
  CANCELLED: [],
};

export const orderTransitions: Record<OrderState, OrderState[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'CANCELLED', 'EXPIRED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY_FOR_PICKUP', 'CANCELLED'],
  READY_FOR_PICKUP: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export const paymentTransitions: Record<PaymentState, PaymentState[]> = {
  PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['REFUNDED'],
  REJECTED: [],
  CANCELLED: [],
  REFUNDED: [],
};

export function canTransition<S extends string>(table: Record<S, S[]>, from: S, to: S): boolean {
  return table[from].includes(to);
}

function assert<S extends string>(
  table: Record<S, S[]>,
  from: S,
  to: S,
  code: string,
  label: string,
): void {
  if (!canTransition(table, from, to)) {
    throw new AppError(`Não é possível mudar ${label} de ${from} para ${to}.`, 409, code, {
      from,
      to,
      allowed: table[from],
    });
  }
}

export const assertAppointmentTransition = (from: AppointmentState, to: AppointmentState) =>
  assert(appointmentTransitions, from, to, 'INVALID_APPOINTMENT_TRANSITION', 'o agendamento');

export const assertWorkOrderTransition = (from: WorkOrderState, to: WorkOrderState) =>
  assert(workOrderTransitions, from, to, 'INVALID_WORK_ORDER_TRANSITION', 'a ordem de serviço');

export const assertOrderTransition = (from: OrderState, to: OrderState) =>
  assert(orderTransitions, from, to, 'INVALID_ORDER_TRANSITION', 'o pedido');

export const assertPaymentTransition = (from: PaymentState, to: PaymentState) =>
  assert(paymentTransitions, from, to, 'INVALID_PAYMENT_TRANSITION', 'o pagamento');
