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

// ----- Equipe -----

export interface StaffAppointment extends Appointment {
  source: 'APP' | 'COUNTER' | 'PHONE';
  bayId: string;
  bay: { id: string; name: string };
  customer: { id: string; name: string; phone: string | null };
}

export interface StaffWorkOrder extends WorkOrder {
  customer: { id: string; name: string; phone: string | null };
  technician: { id: string; name: string } | null;
  bay: { id: string; name: string } | null;
  appointment: { id: string; status: string; startsAt: string; source: string } | null;
  payments: {
    id: string;
    method: string | null;
    status: string;
    amountInCents: number;
    changeInCents: number;
    paidAt: string | null;
  }[];
  fuelLevel: number | null;
  belongings: string | null;
  checkInNotes: string | null;
  damages: { region: string; condition: string; description?: string }[] | null;
  balanceDueReason: string | null;
  estimatedStartAt?: string | null;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  isGuest: boolean;
  vehicles: { id: string; plate: string; make: string; model: string }[];
}

export interface CustomerDetail extends Omit<Customer, 'vehicles'> {
  vehicles: {
    id: string;
    plate: string;
    make: string;
    model: string;
    year: number;
    color: string;
    category: VehicleCategory;
  }[];
}

export interface StaffOrder extends Order {
  customer: { id: string; name: string; phone: string | null };
}

export interface DashboardData {
  workOrdersByStatus: Record<string, number>;
  vehiclesInYard: number;
  pendingApprovals: { count: number; oldestRequestedAt: string | null };
  upcomingAppointments?: {
    id: string;
    startsAt: string;
    status: string;
    vehicle: { plate: string; make: string; model: string };
    customer: { name: string };
  }[];
  occupancyToday?: {
    bayId: string;
    name: string;
    busyMinutes: number;
    openMinutes: number;
    ratio: number;
  }[];
  ordersAwaiting?: number;
  lowStock?: { id: string; name: string; stock: number; minStock: number }[];
  revenueToday?: {
    totalInCents: number;
    byMethod: { method: string | null; amountInCents: number }[];
  };
}

export interface AdminProduct extends Product {
  stock: number;
  minStock: number;
  costInCents: number | null;
  active: boolean;
  lowStock: boolean;
}

export interface AdminService extends Omit<ServiceSummary, 'price' | 'priceFromInCents'> {
  active: boolean;
  reminderDays: number | null;
  reminderKm: number | null;
  prices: { vehicleCategory: VehicleCategory; priceInCents: number; durationMinutes: number }[];
}

export interface Bay {
  id: string;
  name: string;
  type: BayType;
  active: boolean;
  sortOrder: number;
}

export interface BusinessHourRow {
  weekday: number;
  isOpen: boolean;
  opensAt: string;
  closesAt: string;
  breakStartsAt: string | null;
  breakEndsAt: string | null;
}

export interface ScheduleExceptionRow {
  id: string;
  date: string;
  bayId: string | null;
  closed: boolean;
  opensAt: string | null;
  closesAt: string | null;
  reason: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: 'ADMIN' | 'ATENDENTE' | 'TECNICO';
  active: boolean;
}

export interface AuditLogRow {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  reason: string | null;
  createdAt: string;
}
