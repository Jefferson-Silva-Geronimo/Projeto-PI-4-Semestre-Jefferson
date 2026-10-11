import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppButton } from '../../components/AppButton';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { VehicleCard } from '../../components/VehicleCard';
import { useVehicles } from '../../hooks/useVehicles';
import type { ClientStackParamList } from '../../navigation/types';

export function VehiclesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList>>();
  const vehicles = useVehicles();

  return (
    <Screen>
      <ScreenTitle>Meus veículos</ScreenTitle>
      <AppButton title="Adicionar veículo" onPress={() => navigation.navigate('VehicleForm', {})} />
      <ListState
        loading={vehicles.isLoading}
        error={vehicles.error}
        isEmpty={(vehicles.data?.length ?? 0) === 0}
        emptyTitle="Nenhum veículo cadastrado"
        emptyDescription="Cadastre seu veículo para agendar serviços."
        onRetry={() => vehicles.refetch()}
      >
        {vehicles.data?.map((vehicle) => (
          <VehicleCard
            key={vehicle.id}
            vehicle={vehicle}
            onPress={() => navigation.navigate('VehicleDetail', { id: vehicle.id })}
          />
        ))}
      </ListState>
    </Screen>
  );
}
