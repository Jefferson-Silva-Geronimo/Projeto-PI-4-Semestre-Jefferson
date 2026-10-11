import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminProductsScreen,
  ProductFormScreen,
  StockAdjustScreen,
} from '../screens/admin/ProductsAdminScreens';
import {
  BaysScreen,
  BusinessHoursScreen,
  ExceptionsScreen,
  PoliciesScreen,
} from '../screens/admin/ScheduleAdminScreens';
import { ReportsScreen } from '../screens/admin/ReportsScreen';
import { AdminServicesScreen, ServiceFormScreen } from '../screens/admin/ServicesAdminScreens';
import { AuditLogScreen, TeamFormScreen, TeamScreen } from '../screens/admin/TeamAuditScreens';
import { TermsScreen } from '../screens/auth/TermsScreen';
import { NotificationsScreen } from '../screens/client/NotificationsScreen';
import { AddItemScreen } from '../screens/staff/AddItemScreen';
import { AddPhotoScreen } from '../screens/staff/AddPhotoScreen';
import { AgendaScreen } from '../screens/staff/AgendaScreen';
import { CheckInScreen } from '../screens/staff/CheckInScreen';
import { CustomerDetailScreen } from '../screens/staff/CustomerDetailScreen';
import { CustomersScreen } from '../screens/staff/CustomersScreen';
import { DashboardScreen } from '../screens/staff/DashboardScreen';
import { CatalogScreen, MoreScreen } from '../screens/staff/MoreScreens';
import { NewAppointmentScreen } from '../screens/staff/NewAppointmentScreen';
import { NewCustomerScreen } from '../screens/staff/NewCustomerScreen';
import { PaymentScreen } from '../screens/staff/PaymentScreen';
import { QueueScreen } from '../screens/staff/QueueScreen';
import { StaffAppointmentScreen } from '../screens/staff/StaffAppointmentScreen';
import { StaffOrderDetailScreen } from '../screens/staff/StaffOrderDetailScreen';
import { StaffOrdersScreen } from '../screens/staff/StaffOrdersScreen';
import { StaffWorkOrderScreen } from '../screens/staff/StaffWorkOrderScreen';
import { StaffWorkOrdersScreen } from '../screens/staff/StaffWorkOrdersScreen';
import { TasksScreen } from '../screens/staff/TasksScreen';
import { WalkInScreen } from '../screens/staff/WalkInScreen';
import { useTheme } from '../theme/ThemeContext';
import type { StaffStackParamList, StaffTabParamList } from './types';

const Tab = createBottomTabNavigator<StaffTabParamList>();
const Stack = createNativeStackNavigator<StaffStackParamList>();

/** Abas por papel: atendente, administrador e técnico (B9). */
function StaffTabs() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const role = user?.role;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.surface },
        tabBarIcon: () => null,
        tabBarLabelStyle: { fontSize: 13, paddingBottom: 6 },
      }}
    >
      {role === 'TECNICO' ? (
        <>
          <Tab.Screen name="Tasks" component={TasksScreen} options={{ title: 'Minhas tarefas' }} />
          <Tab.Screen name="More" component={MoreScreen} options={{ title: 'Perfil' }} />
        </>
      ) : (
        <>
          <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Painel' }} />
          <Tab.Screen name="Agenda" component={AgendaScreen} options={{ title: 'Agenda' }} />
          <Tab.Screen
            name="WorkOrders"
            component={StaffWorkOrdersScreen}
            options={{ title: 'OS' }}
          />
          {role === 'ADMIN' ? (
            <Tab.Screen name="Catalog" component={CatalogScreen} options={{ title: 'Catálogo' }} />
          ) : (
            <Tab.Screen name="Queue" component={QueueScreen} options={{ title: 'Fila' }} />
          )}
          <Tab.Screen name="More" component={MoreScreen} options={{ title: 'Mais' }} />
        </>
      )}
    </Tab.Navigator>
  );
}

export function StaffNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'Voltar' }}>
      <Stack.Screen name="Tabs" component={StaffTabs} options={{ headerShown: false }} />
      <Stack.Screen
        name="Terms"
        component={TermsScreen}
        options={{ title: 'Termos e privacidade' }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ title: 'Notificações' }}
      />
      <Stack.Screen
        name="StaffAppointment"
        component={StaffAppointmentScreen}
        options={{ title: 'Agendamento' }}
      />
      <Stack.Screen name="CheckIn" component={CheckInScreen} options={{ title: 'Check-in' }} />
      <Stack.Screen
        name="NewAppointment"
        component={NewAppointmentScreen}
        options={{ title: 'Novo agendamento' }}
      />
      <Stack.Screen
        name="WalkIn"
        component={WalkInScreen}
        options={{ title: 'Sem hora marcada' }}
      />
      <Stack.Screen
        name="StaffWorkOrder"
        component={StaffWorkOrderScreen}
        options={{ title: 'Ordem de serviço' }}
      />
      <Stack.Screen
        name="AddItem"
        component={AddItemScreen}
        options={{ title: 'Adicionar item' }}
      />
      <Stack.Screen name="Payment" component={PaymentScreen} options={{ title: 'Pagamento' }} />
      <Stack.Screen name="AddPhoto" component={AddPhotoScreen} options={{ title: 'Foto' }} />
      <Stack.Screen name="Customers" component={CustomersScreen} options={{ title: 'Clientes' }} />
      <Stack.Screen
        name="CustomerDetail"
        component={CustomerDetailScreen}
        options={{ title: 'Cliente' }}
      />
      <Stack.Screen
        name="NewCustomer"
        component={NewCustomerScreen}
        options={{ title: 'Novo cliente' }}
      />
      <Stack.Screen
        name="StaffOrders"
        component={StaffOrdersScreen}
        options={{ title: 'Pedidos' }}
      />
      <Stack.Screen
        name="StaffOrderDetail"
        component={StaffOrderDetailScreen}
        options={{ title: 'Pedido' }}
      />
      <Stack.Screen
        name="AdminServices"
        component={AdminServicesScreen}
        options={{ title: 'Serviços' }}
      />
      <Stack.Screen
        name="ServiceForm"
        component={ServiceFormScreen}
        options={{ title: 'Serviço' }}
      />
      <Stack.Screen
        name="AdminProducts"
        component={AdminProductsScreen}
        options={{ title: 'Produtos' }}
      />
      <Stack.Screen
        name="ProductForm"
        component={ProductFormScreen}
        options={{ title: 'Produto' }}
      />
      <Stack.Screen
        name="StockAdjust"
        component={StockAdjustScreen}
        options={{ title: 'Estoque' }}
      />
      <Stack.Screen name="Bays" component={BaysScreen} options={{ title: 'Boxes' }} />
      <Stack.Screen
        name="BusinessHours"
        component={BusinessHoursScreen}
        options={{ title: 'Horários' }}
      />
      <Stack.Screen
        name="Exceptions"
        component={ExceptionsScreen}
        options={{ title: 'Datas fechadas' }}
      />
      <Stack.Screen name="Policies" component={PoliciesScreen} options={{ title: 'Políticas' }} />
      <Stack.Screen name="Team" component={TeamScreen} options={{ title: 'Equipe' }} />
      <Stack.Screen name="TeamForm" component={TeamFormScreen} options={{ title: 'Nova pessoa' }} />
      <Stack.Screen name="Reports" component={ReportsScreen} options={{ title: 'Relatórios' }} />
      <Stack.Screen name="AuditLog" component={AuditLogScreen} options={{ title: 'Auditoria' }} />
    </Stack.Navigator>
  );
}
