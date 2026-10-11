import { AppTextField } from './AppTextField';
import { isValidPlate, maskPlate, normalizePlate } from '../utils/plate';

interface PlateInputProps {
  /** Valor normalizado (sem hífen, maiúsculas). */
  value: string;
  onChange: (normalized: string) => void;
  error?: string;
}

/**
 * Placa com máscara `ABC-1D23`. Guarda o valor normalizado; a dica descreve o formato por
 * extenso para quem usa leitor de tela.
 */
export function PlateInput({ value, onChange, error }: PlateInputProps) {
  const shown = maskPlate(value);
  const incomplete = value.length === 7 && !isValidPlate(value);

  return (
    <AppTextField
      label="Placa do veículo"
      hint="3 letras, 1 número, 1 letra ou número e 2 números"
      value={shown}
      onChangeText={(text) => onChange(normalizePlate(text))}
      error={error ?? (incomplete ? 'Placa inválida.' : undefined)}
      autoCapitalize="characters"
      autoCorrect={false}
      autoComplete="off"
      maxLength={8}
      placeholder="ABC-1D23"
    />
  );
}
