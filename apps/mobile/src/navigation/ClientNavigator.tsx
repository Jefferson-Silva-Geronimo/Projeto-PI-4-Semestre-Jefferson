import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useCart } from '../hooks/useStore';
import { ActivityScreen } from '../screens/client/ActivityScreen';
import { AppointmentDetailScreen } from '../screens/client/AppointmentDetailScreen';
import { BookingConfirmationScreen } from '../screens/client/BookingConfirmationScreen';
import { BookingScreen } from '../screens/client/BookingScreen';
import { CartScreen } from '../screens/client/CartScreen';
import { EditProfileScreen } from '../screens/client/EditProfileScreen';
import { HomeScreen } from '../screens/client/HomeScreen';
import { NotificationsScreen } from '../screens/client/NotificationsScreen';
import { OrderDetailScreen } from '../screens/client/OrderDetailScreen';
import { RescheduleScreen } from '../screens/client/RescheduleScreen';
import { PrivacyScreen } from '../screens/client/PrivacyScreen';
import { ProductDetailScreen } from '../screens/client/ProductDetailScreen';
import { ProfileScreen } from '../screens/client/ProfileScreen';
import { RemindersScreen } from '../screens/client/RemindersScreen';
import { ServiceDetailScreen } from '../screens/client/ServiceDetailScreen';
import { ServicesScreen } from '../screens/client/ServicesScreen';
import { StoreScreen } from '../screens/client/StoreScreen';
import { VehicleDetailScreen } from '../screens/client/VehicleDetailScreen';
import { VehicleFormScreen } from '../screens/client/VehicleFormScreen';
import { VehiclesScreen } from '../screens/client/VehiclesScreen';
import { WorkOrderDetailScreen } from '../screens/client/WorkOrderDetailScreen';
import { TermsScreen } from '../screens/auth/TermsScreen';
import { useTheme } from '../theme/ThemeContext';
import type { ClientStackParamList, ClientTabParamList } from './types';

const Tab = createBottomTabNavigator<ClientTabParamList>();
const Stack = createNativeStackNavigator<ClientStackParamList>();

function ClientTabs() {
  const { colors } = useTheme();
  const cart = useCart();
  const count = cart.data?.itemCount ?? 0;

  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.surface },
        // Texto sempre visível; sem ícones decorativos (sem informação só por símbolo).
        tabBarIcon: () => null,
        tabBarLabelStyle: { fontSize: 13, paddingBottom: 6 },
        // Fonte ampliada limitada só na barra (≥ 1,5), como no projeto de referência.
        tabBarAllowFontScaling: true,
        headerShown: false,
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Início' }} />
      <Tab.Screen name="Services" component={ServicesScreen} options={{ title: 'Serviços' }} />
      <Tab.Screen
        name="Store"
        component={StoreScreen}
        options={{
          title: 'Loja',
          tabBarAccessibilityLabel: count > 0 ? `Loja, carrinho com ${count} itens` : 'Loja',
          tabBarBadge: count > 0 ? count : undefined,
        }}
      />
      <Tab.Screen name="Activity" component={ActivityScreen} options={{ title: 'Atividades' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Perfil' }} />
    </Tab.Navigator>
  );
}

export function ClientNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'Voltar' }}>
      <Stack.Screen name="Tabs" component={ClientTabs} options={{ headerShown: false }} />
      <Stack.Screen
        name="EditProfile"
        component={EditProfileScreen}
        options={{ title: 'Editar perfil' }}
      />
      <Stack.Screen name="Privacy" component={PrivacyScreen} options={{ title: 'Privacidade' }} />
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
      <Stack.Screen name="Reminders" component={RemindersScreen} options={{ title: 'Lembretes' }} />
      <Stack.Screen
        name="Vehicles"
        component={VehiclesScreen}
        options={{ title: 'Meus veículos' }}
      />
      <Stack.Screen
        name="VehicleForm"
        component={VehicleFormScreen}
        options={{ title: 'Veículo' }}
      />
      <Stack.Screen
        name="VehicleDetail"
        component={VehicleDetailScreen}
        options={{ title: 'Histórico' }}
      />
      <Stack.Screen
        name="ServiceDetail"
        component={ServiceDetailScreen}
        options={{ title: 'Serviço' }}
      />
      <Stack.Screen name="Booking" component={BookingScreen} options={{ title: 'Agendar' }} />
      <Stack.Screen
        name="BookingConfirmation"
        component={BookingConfirmationScreen}
        options={{ title: 'Agendado', headerBackVisible: false }}
      />
      <Stack.Screen
        name="AppointmentDetail"
        component={AppointmentDetailScreen}
        options={{ title: 'Agendamento' }}
      />
      <Stack.Screen
        name="Reschedule"
        component={RescheduleScreen}
        options={{ title: 'Remarcar' }}
      />
      <Stack.Screen
        name="WorkOrderDetail"
        component={WorkOrderDetailScreen}
        options={{ title: 'Ordem de serviço' }}
      />
      <Stack.Screen
        name="ProductDetail"
        component={ProductDetailScreen}
        options={{ title: 'Produto' }}
      />
      <Stack.Screen name="Cart" component={CartScreen} options={{ title: 'Carrinho' }} />
      <Stack.Screen
        name="OrderDetail"
        component={OrderDetailScreen}
        options={{ title: 'Pedido' }}
      />
    </Stack.Navigator>
  );
}
