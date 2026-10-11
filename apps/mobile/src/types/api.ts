import type {
  AppointmentStatus,
  BayType,
  OrderStatus,
  ProductCategory,
  ServiceCategory,
  VehicleCategory,
  WorkOrderStatus,
} from '@autocenter/contracts';

/** Formas de resposta da API consumidas pelo app (espelham os DTOs do backend). */

export interface Paged<T> {
  data: T[];
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
}

export interface Vehicle {
  id: string;
  plate: string;
  make: string;
  model: string;
  year: number;
  color: string;
  category: VehicleCategory;
  fuel: string | null;
  odometerKm: number | null;
  notes: string | null;
}

export interface ServiceSummary {
  id: string;
  name: string;
  description: string;
  includes: string[];
  category: ServiceCategory;
  bayType: BayType;
  warrantyDays: number;
  imageUrl: string | null;
  price: { priceInCents: number; durationMinutes: number } | null;
  priceFromInCents: number | null;
}

export interface AppointmentItem {
  id: string;
  serviceId: string;
  serviceName: string;
  priceInCents: number;
  durationMinutes: number;
}

export interface Appointment {
  id: string;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  totalInCents: number;
  notes: string | null;
  lateCancellation: boolean;
  cancelReason: string | null;
  vehicle: Pick<Vehicle, 'id' | 'plate' | 'make' | 'model' | 'color'>;
  items: AppointmentItem[];
}

export interface Availability {
  date: string;
  durationMinutes: number;
  totalInCents: number;
  slots: string[];
}

export interface WorkOrderItem {
  id: string;
  kind: 'SERVICE' | 'PART' | 'FEE' | 'DISCOUNT';
  description: string;
  quantity: number;
  unitPriceInCents: number;
  subtotalInCents: number;
  approvalStatus: 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  approvalChannel: 'APP' | 'PHONE' | 'COUNTER' | null;
  reason: string | null;
  warrantyDays: number | null;
}

export interface WorkOrderPhoto {
  id: string;
  stage: 'CHECK_IN' | 'DAMAGE' | 'PROGRESS' | 'CHECK_OUT';
  url: string;
  caption: string;
}

export interface WorkOrder {
  id: string;
  number: number;
  status: WorkOrderStatus;
  odometerKm: number | null;
  subtotalInCents: number;
  discountInCents: number;
  totalInCents: number;
  paidInCents: number;
  balanceInCents: number;
  startedAt: string | null;
  readyAt: string | null;
  deliveredAt: string | null;
  warrantyUntil: string | null;
  createdAt: string;
  vehicle: Pick<Vehicle, 'id' | 'plate' | 'make' | 'model' | 'color'>;
  items: WorkOrderItem[];
  photos: WorkOrderPhoto[];
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  brand: string | null;
  category: ProductCategory;
  priceInCents: number;
  imageUrl: string | null;
  inStock: boolean;
  available: number;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  imageUrl: string | null;
  unitPriceInCents: number;
  quantity: number;
  subtotalInCents: number;
  available: number;
  purchasable: boolean;
}

export interface Cart {
  items: CartItem[];
  itemCount: number;
  totalInCents: number;
}

export interface Order {
  id: string;
  status: OrderStatus;
  totalInCents: number;
  expiresAt: string | null;
  createdAt: string;
  canRetryPayment: boolean;
  items: {
    id: string;
    productName: string;
    quantity: number;
    unitPriceInCents: number;
    subtotalInCents: number;
  }[];
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  data: Record<string, unknown> | null;
}

export interface Reminder {
  id: string;
  title: string;
  dueDate: string | null;
  dueKm: number | null;
  vehicle: { id: string; plate: string; make: string; model: string };
}
