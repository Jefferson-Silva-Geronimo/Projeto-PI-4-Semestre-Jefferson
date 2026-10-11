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
  Activity: undefined;
  Profile: undefined;
};

export type ClientStackParamList = {
  Tabs: undefined;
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
  // Ordens de serviço
  WorkOrderDetail: { id: string };
  // Loja
  ProductDetail: { id: string };
  Cart: undefined;
  OrderDetail: { id: string };
};
