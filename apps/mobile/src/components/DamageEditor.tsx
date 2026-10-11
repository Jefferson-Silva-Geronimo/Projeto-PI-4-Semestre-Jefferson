import { useState } from 'react';
import { Text, View } from 'react-native';
import { AppButton } from './AppButton';
import { AppTextField } from './AppTextField';
import { ChoiceChips } from './ChoiceChips';
import { useTheme } from '../theme/ThemeContext';

export interface DamageEntry {
  region: string;
  condition: string;
  description?: string;
}

const REGION_LABEL: Record<string, string> = {
  FRONT_BUMPER: 'Para-choque dianteiro',
  REAR_BUMPER: 'Para-choque traseiro',
  HOOD: 'Capô',
  ROOF: 'Teto',
  TRUNK: 'Porta-malas',
  DOOR_FRONT_LEFT: 'Porta dianteira esquerda',
  DOOR_FRONT_RIGHT: 'Porta dianteira direita',
  DOOR_REAR_LEFT: 'Porta traseira esquerda',
  DOOR_REAR_RIGHT: 'Porta traseira direita',
  FENDER_LEFT: 'Paralama esquerdo',
  FENDER_RIGHT: 'Paralama direito',
  WINDSHIELD: 'Para-brisa',
  REAR_WINDOW: 'Vidro traseiro',
  MIRRORS: 'Retrovisores',
  WHEELS: 'Rodas',
  INTERIOR: 'Interior',
  OTHER: 'Outra região',
};

const CONDITION_LABEL: Record<string, string> = {
  SCRATCHED: 'Riscado',
  DENTED: 'Amassado',
  BROKEN: 'Quebrado',
  OTHER: 'Outro',
};

export const describeDamage = (damage: DamageEntry): string =>
  `${REGION_LABEL[damage.region] ?? damage.region}: ${CONDITION_LABEL[damage.condition] ?? damage.condition}${
    damage.description ? `, ${damage.description}` : ''
  }`;

/**
 * Checklist de avarias em lista (não só desenho): escolhe a região e a condição, e as avarias
 * registradas ficam em texto com botão de remover.
 */
export function DamageEditor({
  value,
  onChange,
}: {
  value: DamageEntry[];
  onChange: (next: DamageEntry[]) => void;
}) {
  const { colors } = useTheme();
  const [region, setRegion] = useState<string | null>(null);
  const [condition, setCondition] = useState<string | null>(null);
  const [description, setDescription] = useState('');

  function add() {
    if (!region || !condition) return;
    onChange([...value, { region, condition, description: description.trim() || undefined }]);
    setRegion(null);
    setCondition(null);
    setDescription('');
  }

  return (
    <View style={{ gap: 12 }}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}
      >
        Avarias já existentes
      </Text>
      {value.length === 0 ? (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          Nenhuma avaria registrada.
        </Text>
      ) : (
        value.map((damage, index) => (
          <View key={`${damage.region}-${index}`} style={{ gap: 4 }}>
            <Text style={{ color: colors.textPrimary, fontSize: 16 }}>
              {describeDamage(damage)}
            </Text>
            <AppButton
              title="Remover"
              variant="secondary"
              accessibilityHint={`Remove ${describeDamage(damage)}`}
              onPress={() => onChange(value.filter((_, i) => i !== index))}
            />
          </View>
        ))
      )}
      <ChoiceChips
        groupLabel="Região do veículo"
        value={region}
        onChange={setRegion}
        options={Object.entries(REGION_LABEL).map(([key, label]) => ({ value: key, label }))}
      />
      <ChoiceChips
        groupLabel="Condição"
        value={condition}
        onChange={setCondition}
        options={Object.entries(CONDITION_LABEL).map(([key, label]) => ({ value: key, label }))}
      />
      <AppTextField label="Detalhe (opcional)" value={description} onChangeText={setDescription} />
      <AppButton
        title="Adicionar avaria"
        variant="secondary"
        onPress={add}
        disabled={!region || !condition}
      />
    </View>
  );
}
