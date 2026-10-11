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
  useAdjustStock,
  useAdminProduct,
  useAdminProducts,
  useSaveProduct,
  useStockMovements,
  useToggleProduct,
} from '../../hooks/useAdmin';
import { PRODUCT_CATEGORY_LABEL } from '../../i18n/labels';
import type { StaffStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { formatCurrency, formatDateTime } from '../../utils/format';

const toCents = (text: string): number => Math.round(Number(text.replace(',', '.')) * 100);

export function AdminProductsScreen({
  navigation,
}: NativeStackScreenProps<StaffStackParamList, 'AdminProducts'>) {
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const products = useAdminProducts(search);
  const toggle = useToggleProduct();

  return (
    <Screen>
      <ScreenTitle>Produtos</ScreenTitle>
      <AppButton title="Novo produto" onPress={() => navigation.navigate('ProductForm', {})} />
      <AppTextField label="Buscar produto ou SKU" value={search} onChangeText={setSearch} />
      <FeedbackMessage message={toggle.error?.message} />
      <ListState
        loading={products.isLoading}
        error={products.error}
        isEmpty={(products.data?.length ?? 0) === 0}
        emptyTitle="Nenhum produto"
        onRetry={() => products.refetch()}
      >
        {products.data?.map((product) => (
          <Card
            key={product.id}
            highlight={product.lowStock}
            accessibilityLabel={`${product.name}, estoque ${product.stock}${
              product.lowStock ? ', abaixo do mínimo' : ''
            }, ${product.active ? 'ativo' : 'inativo'}`}
          >
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
              {product.name}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              {product.sku} · {formatCurrency(product.priceInCents)} · estoque {product.stock}
              {product.lowStock ? ' (abaixo do mínimo)' : ''} ·{' '}
              {product.active ? 'ativo' : 'inativo'}
            </Text>
            <AppButton
              title="Editar"
              variant="secondary"
              accessibilityHint={`Edita ${product.name}`}
              onPress={() => navigation.navigate('ProductForm', { id: product.id })}
            />
            <AppButton
              title="Ajustar estoque"
              variant="secondary"
              onPress={() => navigation.navigate('StockAdjust', { id: product.id })}
            />
            <AppButton
              title={product.active ? 'Inativar' : 'Ativar'}
              variant="secondary"
              onPress={() => toggle.mutate({ id: product.id, active: !product.active })}
            />
          </Card>
        ))}
      </ListState>
    </Screen>
  );
}

function parseFitments(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [make = '', model = '', from = '', to = ''] = line.split(',').map((p) => p.trim());
      return {
        make,
        model: model || null,
        yearFrom: from ? Number(from) : null,
        yearTo: to ? Number(to) : null,
      };
    });
}

export function ProductFormScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'ProductForm'>) {
  const id = route.params?.id;
  const existing = useAdminProduct(id);
  const save = useSaveProduct(id);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<string>('OUTROS');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('0');
  const [imageUrl, setImageUrl] = useState('');
  const [fitments, setFitments] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    const product = existing.data;
    if (!product) return;
    setSku(product.sku);
    setName(product.name);
    setDescription(product.description);
    setBrand(product.brand ?? '');
    setCategory(product.category);
    setPrice((product.priceInCents / 100).toFixed(2).replace('.', ','));
    setCost(
      product.costInCents === null ? '' : (product.costInCents / 100).toFixed(2).replace('.', ','),
    );
    setMinStock(String(product.minStock));
    setImageUrl(product.imageUrl ?? '');
    setFitments(
      product.fitments
        .map((f) =>
          [f.make, f.model ?? '', f.yearFrom ?? '', f.yearTo ?? '']
            .join(', ')
            .replace(/(, )+$/, ''),
        )
        .join('\n'),
    );
  }, [existing.data]);

  function submit() {
    const priceInCents = toCents(price);
    if (!sku.trim() || !name.trim() || !description.trim() || !(priceInCents > 0)) {
      setError('Preencha SKU, nome, descrição e um preço maior que zero.');
      return;
    }
    setError(undefined);
    const body: Record<string, unknown> = {
      sku: sku.trim(),
      name: name.trim(),
      description: description.trim(),
      brand: brand.trim() || null,
      category,
      priceInCents,
      costInCents: cost.trim() ? toCents(cost) : null,
      minStock: Number(minStock) || 0,
      imageUrl: imageUrl.trim() || null,
      fitments: parseFitments(fitments),
    };
    if (!id) body.stock = Number(stock) || 0;
    save.mutate(body, { onSuccess: () => navigation.goBack() });
  }

  return (
    <Screen>
      <ScreenTitle>{id ? 'Editar produto' : 'Novo produto'}</ScreenTitle>
      <FeedbackMessage message={error ?? save.error?.message} />
      <AppTextField label="SKU" value={sku} onChangeText={setSku} autoCapitalize="characters" />
      <AppTextField label="Nome" value={name} onChangeText={setName} />
      <AppTextField label="Descrição" value={description} onChangeText={setDescription} multiline />
      <AppTextField label="Marca (opcional)" value={brand} onChangeText={setBrand} />
      <ChoiceChips
        groupLabel="Categoria"
        value={category}
        onChange={setCategory}
        options={Object.entries(PRODUCT_CATEGORY_LABEL).map(([value, label]) => ({ value, label }))}
      />
      <AppTextField
        label="Preço de venda (R$)"
        value={price}
        onChangeText={setPrice}
        keyboardType="decimal-pad"
      />
      <AppTextField
        label="Custo (R$, opcional)"
        value={cost}
        onChangeText={setCost}
        keyboardType="decimal-pad"
      />
      {id ? null : (
        <AppTextField
          label="Estoque inicial"
          value={stock}
          onChangeText={(t) => setStock(t.replace(/\D/g, ''))}
          keyboardType="number-pad"
        />
      )}
      <AppTextField
        label="Estoque mínimo"
        value={minStock}
        onChangeText={(t) => setMinStock(t.replace(/\D/g, ''))}
        keyboardType="number-pad"
      />
      <AppTextField
        label="Link da imagem (opcional)"
        value={imageUrl}
        onChangeText={setImageUrl}
        autoCapitalize="none"
        keyboardType="url"
      />
      <AppTextField
        label="Compatibilidade (uma por linha: marca, modelo, ano de, ano até)"
        hint="Em branco = serve em qualquer veículo"
        value={fitments}
        onChangeText={setFitments}
        multiline
      />
      <AppButton
        title="Salvar produto"
        onPress={submit}
        loading={save.isPending}
        loadingLabel="Salvando"
      />
    </Screen>
  );
}

const REASONS = [
  { value: 'PURCHASE', label: 'Entrada de compra' },
  { value: 'ADJ_UP', label: 'Ajuste para mais' },
  { value: 'ADJ_DOWN', label: 'Ajuste para menos' },
  { value: 'LOSS', label: 'Perda' },
];

/** RF-LOJ-07: movimentação de estoque com motivo e histórico. */
export function StockAdjustScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'StockAdjust'>) {
  const { id } = route.params;
  const { colors } = useTheme();
  const product = useAdminProduct(id);
  const movements = useStockMovements(id);
  const adjust = useAdjustStock(id);
  const [reason, setReason] = useState('PURCHASE');
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  function submit() {
    const amount = Number(quantity);
    if (!(amount > 0)) {
      setError('Informe a quantidade.');
      return;
    }
    if (note.trim().length < 3) {
      setError('Informe o motivo da movimentação.');
      return;
    }
    setError(undefined);
    const payload =
      reason === 'PURCHASE'
        ? { reason: 'PURCHASE' as const, quantity: amount }
        : reason === 'LOSS'
          ? { reason: 'LOSS' as const, quantity: amount }
          : { reason: 'ADJUSTMENT' as const, quantity: reason === 'ADJ_DOWN' ? -amount : amount };
    adjust.mutate(
      { ...payload, note: note.trim() },
      {
        onSuccess: () => {
          setQuantity('');
          setNote('');
          movements.refetch();
          product.refetch();
        },
      },
    );
  }

  return (
    <Screen>
      <ScreenTitle>Ajustar estoque</ScreenTitle>
      <Text style={{ color: colors.textPrimary, fontSize: 18 }}>
        {product.data?.name}: {product.data?.stock ?? '–'} em estoque
      </Text>
      <FeedbackMessage message={error ?? adjust.error?.message} />
      <ChoiceChips groupLabel="Motivo" options={REASONS} value={reason} onChange={setReason} />
      <AppTextField
        label="Quantidade"
        value={quantity}
        onChangeText={(t) => setQuantity(t.replace(/\D/g, ''))}
        keyboardType="number-pad"
      />
      <AppTextField label="Observação" value={note} onChangeText={setNote} />
      <AppButton title="Registrar movimentação" onPress={submit} loading={adjust.isPending} />
      <AppButton title="Voltar" variant="secondary" onPress={() => navigation.goBack()} />

      <Section title="Histórico">
        {movements.data?.data.map((m) => (
          <Text key={m.id} style={{ color: colors.textPrimary, fontSize: 14 }}>
            {formatDateTime(m.createdAt)}: {m.delta > 0 ? `+${m.delta}` : m.delta} (saldo{' '}
            {m.balanceAfter}){m.note ? ` · ${m.note}` : ''}
          </Text>
        ))}
      </Section>
    </Screen>
  );
}
