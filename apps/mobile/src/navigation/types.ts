import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token?: string } | undefined;
  Terms: undefined;
};

export type ClientTabParamList = {
  Home: undefined;
  Services: undefined;
  Store: undefined;
  Activity: { tab?: 'appointments' | 'workOrders' | 'orders' } | undefined;
  Profile: undefined;
};

export type ClientStackParamList = {
  Tabs: NavigatorScreenParams<ClientTabParamList> | undefined;
  // Perfil e conta
  EditProfile: undefined;
  Privacy: undefined;
  Terms: undefined;
  Notifications: undefined;
  Reminders: undefined;
  // Veículos
  Vehicles: undefined;
  VehicleForm: { id?: string } | undefined;
  VehicleDetail: { id: string };
  // Serviços e agenda
  ServiceDetail: { id: string };
  Booking: { serviceId?: string } | undefined;
  BookingConfirmation: { appointmentId: string };
  AppointmentDetail: { id: string };
  Reschedule: { id: string };
  // Ordens de serviço
  WorkOrderDetail: { id: string };
  // Loja
  ProductDetail: { id: string };
  Cart: undefined;
  OrderDetail: { id: string };
};

export type StaffTabParamList = {
  Dashboard: undefined;
  Agenda: undefined;
  WorkOrders: undefined;
  Queue: undefined;
  Catalog: undefined;
  More: undefined;
  Tasks: undefined;
  StaffProfile: undefined;
};

export type StaffStackParamList = {
  Tabs: undefined;
  Terms: undefined;
  Notifications: undefined;
  // Agenda e atendimento
  StaffAppointment: { id: string };
  CheckIn: { appointmentId: string };
  NewAppointment: { customerId?: string } | undefined;
  WalkIn: { customerId?: string } | undefined;
  // Ordens de serviço
  StaffWorkOrder: { id: string };
  AddItem: { workOrderId: string };
  Payment: { workOrderId: string };
  AddPhoto: { workOrderId: string };
  // Clientes e pedidos
  Customers: undefined;
  CustomerDetail: { id: string };
  NewCustomer: undefined;
  StaffOrders: undefined;
  StaffOrderDetail: { id: string };
  // Administração
  AdminServices: undefined;
  ServiceForm: { id?: string } | undefined;
  AdminProducts: undefined;
  ProductForm: { id?: string } | undefined;
  StockAdjust: { id: string };
  Bays: undefined;
  BusinessHours: undefined;
  Exceptions: undefined;
  Policies: undefined;
  Team: undefined;
  TeamForm: { id?: string } | undefined;
  AuditLog: undefined;
  Reports: undefined;
};
