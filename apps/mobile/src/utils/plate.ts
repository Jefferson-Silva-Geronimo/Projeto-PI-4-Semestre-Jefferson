/** BR-22: `AAA0000` (antiga) ou `AAA0A00` (Mercosul). */
export const PLATE_REGEX = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;

/** Maiúsculas, sem hífen/espaços, no máximo 7 caracteres (valor guardado/enviado). */
export function normalizePlate(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 7);
}

/** Máscara de exibição: `ABC1D23` → `ABC-1D23`. */
export function maskPlate(normalized: string): string {
  return normalized.length > 3 ? `${normalized.slice(0, 3)}-${normalized.slice(3)}` : normalized;
}

/** Leitura por caractere para leitor de tela (só no rótulo, nunca no valor): "A B C 1 D 2 3". */
export function spellPlate(normalized: string): string {
  return normalized.split('').join(' ');
}

export function isValidPlate(normalized: string): boolean {
  return PLATE_REGEX.test(normalized);
}
