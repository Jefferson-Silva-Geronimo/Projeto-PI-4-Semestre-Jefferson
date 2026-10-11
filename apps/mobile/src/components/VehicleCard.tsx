import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { maskPlate, spellPlate } from '../utils/plate';

export interface VehicleSummary {
  id: string;
  plate: string;
  make: string;
  model: string;
  color: string;
  category?: string;
}

const CATEGORY_LABEL: Record<string, string> = {
  MOTO: 'moto',
  HATCH: 'hatch',
  SEDAN: 'sedan',
  SUV: 'SUV',
  PICKUP: 'picape',
  VAN: 'van',
};

/** Descrição falada sem IDs técnicos: "Fiat Argo, placa A B C 1 D 2 3, preto, hatch". */
export function describeVehicle(vehicle: VehicleSummary): string {
  const parts = [
    `${vehicle.make} ${vehicle.model}`,
    `placa ${spellPlate(vehicle.plate)}`,
    vehicle.color.toLowerCase(),
  ];
  if (vehicle.category) parts.push(CATEGORY_LABEL[vehicle.category] ?? vehicle.category);
  return parts.join(', ');
}

interface VehicleCardProps {
  vehicle: VehicleSummary;
  onPress?: () => void;
  selected?: boolean;
}

export function VehicleCard({ vehicle, onPress, selected }: VehicleCardProps) {
  const { colors, sizes, borderWidth } = useTheme();
  const content = (
    <View style={{ gap: 2 }}>
      <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '600' }}>
        {vehicle.make} {vehicle.model}
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
        {maskPlate(vehicle.plate)} · {vehicle.color}
      </Text>
    </View>
  );

  const style = {
    minHeight: sizes.minTouch,
    padding: 16,
    borderRadius: sizes.radius,
    borderWidth: Math.max(borderWidth, selected ? 2 : 1),
    borderColor: selected ? colors.primary : colors.borderControl,
    backgroundColor: colors.surface,
  } as const;

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={describeVehicle(vehicle)} style={style}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={describeVehicle(vehicle)}
      accessibilityState={selected === undefined ? undefined : { selected }}
      aria-selected={selected}
      onPress={onPress}
      style={style}
    >
      {content}
    </Pressable>
  );
}
