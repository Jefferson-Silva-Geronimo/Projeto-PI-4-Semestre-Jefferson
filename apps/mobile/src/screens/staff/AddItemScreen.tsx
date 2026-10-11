import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { AppCheckbox } from '../../components/AppCheckbox';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useAuth } from '../../contexts/AuthContext';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useServices } from '../../hooks/useCatalog';
import { useAddWorkOrderItem, type NewItem } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import type { AdminProduct, Paged } from '../../types/api';
import { formatCurrency } from '../../utils/format';

type Kind = NewItem['kind'];

const KINDS: { value: Kind; label: string }[] = [
  { value: 'SERVICE', label: 'Serviço' },
  { value: 'PART', label: 'Peça' },
  { value: 'FEE', label: 'Taxa' },
  { value: 'DISCOUNT', label: 'Desconto' },
];

const toCents = (text: string): number => Math.round(Number(text.replace(',', '.')) * 100);

/** RF-OS-03/04: serviço, peça, taxa ou desconto; extras podem exigir aprovação do cliente. */
export function AddItemScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'AddItem'>) {
  const { workOrderId } = route.params;
  const { user } = useAuth();
  const { colors } = useTheme();
  const isTech = user?.role === 'TECNICO';
  const add = useAddWorkOrderItem(workOrderId);

  const [kind, setKind] = useState<Kind>('SERVICE');
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [localError, setLocalError] = useState<string>();

  const services = useServices({}, { enabled: kind === 'SERVICE' });
  const products = useApiQuery<AdminProduct[]>(
    ['staff', 'products-pick'],
    async (api) => (await api.get<Paged<AdminProduct>>('/v1/products?pageSize=100')).data.data,
    { enabled: kind === 'PART' },
  );

  function submit() {
    setLocalError(undefined);
    let item: NewItem | null = null;
    if (kind === 'SERVICE' && serviceId) item = { kind, serviceId, requiresApproval };
    if (kind === 'PART' && productId) {
      item = { kind, productId, quantity: Math.max(1, Number(quantity) || 1), requiresApproval };
    }
    if (kind === 'FEE') {
      const cents = toCents(amount);
      if (description.trim().length < 2 || !(cents > 0)) {
        setLocalError('Informe a descrição e um valor maior que zero.');
        return;
      }
      item = { kind, description: description.trim(), unitPriceInCents: cents, requiresApproval };
    }
    if (kind === 'DISCOUNT') {
      const cents = toCents(amount);
      if (description.trim().length < 2 || !(cents > 0) || reason.trim().length < 5) {
        setLocalError('Informe descrição, valor e o motivo do desconto (mín. 5 caracteres).');
        return;
      }
      item = { kind, description: description.trim(), amountInCents: cents, reason: reason.trim() };
    }
    if (!item) {
      setLocalError('Escolha o item.');
      return;
    }
    add.mutate(item, { onSuccess: () => navigation.goBack() });
  }

  const options = isTech ? KINDS.filter((k) => k.value !== 'DISCOUNT') : KINDS;

  return (
    <Screen>
      <ScreenTitle>Adicionar item</ScreenTitle>
      <FeedbackMessage message={localError ?? add.error?.message} />
      <ChoiceChips groupLabel="Tipo" options={options} value={kind} onChange={setKind} />

      {kind === 'SERVICE' ? (
        <ChoiceChips
          groupLabel="Serviço"
          value={serviceId}
          onChange={setServiceId}
          options={(services.data ?? []).map((s) => ({
            value: s.id,
            label: s.name,
            description: s.priceFromInCents
              ? `a partir de ${formatCurrency(s.priceFromInCents)}`
              : undefined,
          }))}
        />
      ) : null}

      {kind === 'PART' ? (
        <>
          <ChoiceChips
            groupLabel="Peça"
            value={productId}
            onChange={setProductId}
            options={(products.data ?? []).map((p) => ({
              value: p.id,
              label: p.name,
              description: `${formatCurrency(p.priceInCents)}${p.inStock ? '' : ', sem estoque'}`,
            }))}
          />
          <AppTextField
            label="Quantidade"
            value={quantity}
            onChangeText={(t) => setQuantity(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
          />
        </>
      ) : null}

      {kind === 'FEE' || kind === 'DISCOUNT' ? (
        <>
          <AppTextField label="Descrição" value={description} onChangeText={setDescription} />
          <AppTextField
            label="Valor em reais"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            hint="Exemplo: 25,90"
          />
        </>
      ) : null}

      {kind === 'DISCOUNT' ? (
        <AppTextField
          label="Motivo do desconto"
          value={reason}
          onChangeText={setReason}
          multiline
        />
      ) : null}

      {kind !== 'DISCOUNT' ? (
        isTech ? (
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
            Itens adicionados pelo técnico sempre pedem a aprovação do cliente.
          </Text>
        ) : (
          <AppCheckbox
            label="Pedir aprovação do cliente"
            checked={requiresApproval}
            onChange={setRequiresApproval}
          />
        )
      ) : null}

      <AppButton
        title="Adicionar à ordem de serviço"
        onPress={submit}
        loading={add.isPending}
        loadingLabel="Adicionando"
      />
    </Screen>
  );
}
