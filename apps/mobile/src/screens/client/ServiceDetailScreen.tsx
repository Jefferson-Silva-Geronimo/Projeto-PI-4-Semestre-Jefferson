import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { ErrorState } from '../../components/ListState';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useService } from '../../hooks/useCatalog';
import { SERVICE_CATEGORY_LABEL } from '../../i18n/labels';
import type { ClientStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency } from '../../utils/format';

export function ServiceDetailScreen({
  navigation,
  route,
}: NativeStackScreenProps<ClientStackParamList, 'ServiceDetail'>) {
  const { id } = route.params;
  const service = useService(id);
  const { colors } = useTheme();

  if (service.isLoading)
    return (
      <Screen>
        <LoadingIndicator />
      </Screen>
    );
  if (service.error || !service.data) {
    return (
      <Screen>
        <ErrorState
          message={service.error?.message ?? 'Serviço não encontrado.'}
          onRetry={() => service.refetch()}
        />
      </Screen>
    );
  }

  const data = service.data;
  return (
    <Screen>
      <ScreenTitle>{data.name}</ScreenTitle>
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
        {SERVICE_CATEGORY_LABEL[data.category]}
      </Text>
      <Text style={{ color: colors.textPrimary, fontSize: 16 }}>{data.description}</Text>

      {data.priceFromInCents !== null ? (
        <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700' }}>
          A partir de {formatCurrency(data.priceFromInCents)}
        </Text>
      ) : null}
      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
        O valor exato e a duração dependem da categoria do seu veículo e aparecem no agendamento.
      </Text>

      {data.includes.length > 0 ? (
        <View style={{ gap: 4 }}>
          <Text
            accessibilityRole="header"
            style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}
          >
            O que inclui
          </Text>
          {data.includes.map((item) => (
            <Text key={item} style={{ color: colors.textPrimary, fontSize: 16 }}>
              • {item}
            </Text>
          ))}
        </View>
      ) : null}

      {data.warrantyDays > 0 ? (
        <Text style={{ color: colors.textPrimary, fontSize: 16 }}>
          Garantia de {data.warrantyDays} dias.
        </Text>
      ) : null}

      <AppButton
        title="Agendar este serviço"
        onPress={() => navigation.navigate('Booking', { serviceId: id })}
      />
    </Screen>
  );
}
