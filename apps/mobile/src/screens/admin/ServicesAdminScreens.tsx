import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { Card } from '../../components/Card';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { ListState } from '../../components/ListState';
import { Screen } from '../../components/Screen';
import { Section } from '../../components/Section';
import { ScreenTitle } from '../../components/ScreenTitle';
import {
  useAdminService,
  useAdminServices,
  useSaveService,
  useToggleService,
  type ServicePayload,
} from '../../hooks/useAdmin';
import { SERVICE_CATEGORY_LABEL, VEHICLE_CATEGORY_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency } from '../../utils/format';

export function AdminServicesScreen({
  navigation,
}: NativeStackScreenProps<StaffStackParamList, 'AdminServices'>) {
  const { colors } = useTheme();
  const services = useAdminServices();
  const toggle = useToggleService();

  return (
    <Screen>
      <ScreenTitle>Serviços</ScreenTitle>
      <AppButton title="Novo serviço" onPress={() => navigation.navigate('ServiceForm', {})} />
      <FeedbackMessage message={toggle.error?.message} />
      <ListState
        loading={services.isLoading}
        error={services.error}
        isEmpty={(services.data?.length ?? 0) === 0}
        emptyTitle="Nenhum serviço"
        onRetry={() => services.refetch()}
      >
        {services.data?.map((service) => (
          <Card
            key={service.id}
            accessibilityLabel={`${service.name}, ${service.active ? 'ativo' : 'inativo'}, ${
              service.prices.length
            } categorias de veículo`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              {service.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {service.active ? 'Ativo' : 'Inativo'} ·{' '}
              {service.prices.length > 0
                ? `a partir de ${formatCurrency(Math.min(...service.prices.map((p) => p.priceInCents)))}`
                : 'sem preços'}
            </Text>
            <AppButton
              title="Editar"
              variant="secondary"
              accessibilityHint={`Edita ${service.name}`}
              onPress={() => navigation.navigate('ServiceForm', { id: service.id })}
            />
            <AppButton
              title={service.active ? 'Inativar' : 'Ativar'}
              variant="secondary"
              accessibilityHint={`${service.active ? 'Inativa' : 'Ativa'} ${service.name}`}
              onPress={() => toggle.mutate({ id: service.id, active: !service.active })}
            />
          </Card>
        ))}
      </ListState>
    </Screen>
  );
}

const BAY_TYPES = [
  { value: 'WASH', label: 'Lavagem' },
  { value: 'LIFT', label: 'Elevador' },
  { value: 'ALIGNMENT', label: 'Alinhamento' },
  { value: 'GENERAL', label: 'Geral' },
];
const CATEGORIES = Object.keys(VEHICLE_CATEGORY_LABEL);

const toCents = (text: string): number => Math.round(Number(text.replace(',', '.')) * 100);

/** Matriz de preço e duração por categoria de veículo (RF-SRV-02/03). */
export function ServiceFormScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'ServiceForm'>) {
  const id = route.params?.id;
  const existing = useAdminService(id);
  const save = useSaveService(id);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [includes, setIncludes] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [bayType, setBayType] = useState<string | null>(null);
  const [warranty, setWarranty] = useState('0');
  const [imageUrl, setImageUrl] = useState('');
  const [prices, setPrices] = useState<Record<string, { price: string; minutes: string }>>({});
  const [error, setError] = useState<string>();

  useEffect(() => {
    const service = existing.data;
    if (!service) return;
    setName(service.name);
    setDescription(service.description);
    setIncludes(service.includes.join('\n'));
    setCategory(service.category);
    setBayType(service.bayType);
    setWarranty(String(service.warrantyDays));
    setImageUrl(service.imageUrl ?? '');
    setPrices(
      Object.fromEntries(
        service.prices.map((p) => [
          p.vehicleCategory,
          {
            price: (p.priceInCents / 100).toFixed(2).replace('.', ','),
            minutes: String(p.durationMinutes),
          },
        ]),
      ),
    );
  }, [existing.data]);

  function submit() {
    const matrix: ServicePayload['prices'] = [];
    for (const key of CATEGORIES) {
      const row = prices[key];
      if (!row?.price?.trim()) continue; // sem preço = categoria não atendida
      const cents = toCents(row.price);
      const minutes = Number(row.minutes);
      if (!(cents > 0) || !(minutes >= 15) || minutes % 15 !== 0) {
        setError(
          `Confira ${VEHICLE_CATEGORY_LABEL[key as keyof typeof VEHICLE_CATEGORY_LABEL]}: informe um valor e uma duração em múltiplos de 15 minutos.`,
        );
        return;
      }
      matrix.push({ vehicleCategory: key, priceInCents: cents, durationMinutes: minutes });
    }
    if (!name.trim() || !description.trim() || !category || !bayType || matrix.length === 0) {
      setError('Preencha nome, descrição, categoria, tipo de box e ao menos um preço.');
      return;
    }
    setError(undefined);
    save.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        includes: includes
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        category,
        bayType,
        warrantyDays: Number(warranty) || 0,
        imageUrl: imageUrl.trim() || null,
        prices: matrix,
      },
      { onSuccess: () => navigation.goBack() },
    );
  }

  return (
    <Screen>
      <ScreenTitle>{id ? 'Editar serviço' : 'Novo serviço'}</ScreenTitle>
      <FeedbackMessage message={error ?? save.error?.message} />
      <AppTextField label="Nome" value={name} onChangeText={setName} />
      <AppTextField label="Descrição" value={description} onChangeText={setDescription} multiline />
      <AppTextField
        label="O que inclui (um item por linha)"
        value={includes}
        onChangeText={setIncludes}
        multiline
      />
      <ChoiceChips
        groupLabel="Categoria"
        value={category}
        onChange={setCategory}
        options={Object.entries(SERVICE_CATEGORY_LABEL).map(([value, label]) => ({ value, label }))}
      />
      <ChoiceChips
        groupLabel="Tipo de box"
        value={bayType}
        onChange={setBayType}
        options={BAY_TYPES}
      />
      <AppTextField
        label="Garantia em dias"
        value={warranty}
        onChangeText={(t) => setWarranty(t.replace(/\D/g, ''))}
        keyboardType="number-pad"
      />
      <AppTextField
        label="Link da imagem (opcional)"
        value={imageUrl}
        onChangeText={setImageUrl}
        autoCapitalize="none"
        keyboardType="url"
      />
      <Section title="Preço e duração por categoria">
        <Text style={{ fontSize: 14 }}>
          Deixe o preço em branco para não atender a categoria. A duração deve ser múltipla de 15.
        </Text>
        {CATEGORIES.map((key) => {
          const label = VEHICLE_CATEGORY_LABEL[key as keyof typeof VEHICLE_CATEGORY_LABEL];
          return (
            <Section key={key} title={label}>
              <AppTextField
                label={`Preço para ${label} (R$)`}
                value={prices[key]?.price ?? ''}
                onChangeText={(text) =>
                  setPrices((current) => ({
                    ...current,
                    [key]: { price: text, minutes: current[key]?.minutes ?? '30' },
                  }))
                }
                keyboardType="decimal-pad"
              />
              <AppTextField
                label={`Duração para ${label} (minutos)`}
                value={prices[key]?.minutes ?? ''}
                onChangeText={(text) =>
                  setPrices((current) => ({
                    ...current,
                    [key]: { price: current[key]?.price ?? '', minutes: text.replace(/\D/g, '') },
                  }))
                }
                keyboardType="number-pad"
              />
            </Section>
          );
        })}
      </Section>
      <AppButton
        title="Salvar serviço"
        onPress={submit}
        loading={save.isPending}
        loadingLabel="Salvando"
      />
    </Screen>
  );
}
