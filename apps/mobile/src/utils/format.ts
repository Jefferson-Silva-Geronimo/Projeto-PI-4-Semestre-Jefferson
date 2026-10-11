/** Formatação por `Intl` no fuso da unidade (RNF-10/12). Textos naturais para leitor de tela. */
export const TIMEZONE = 'America/Sao_Paulo';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Centavos → "R$ 120,00". */
export function formatCurrency(cents: number): string {
  return currency.format(cents / 100);
}

function parts(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TIMEZONE, ...options }).format(new Date(iso));
}

/** "09:30" */
export function formatTime(iso: string): string {
  return parts(iso, { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** "12/10/2026" */
export function formatDate(iso: string): string {
  return parts(iso, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** "segunda-feira, 12 de outubro" */
export function formatDateLong(iso: string): string {
  return parts(iso, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** "12/10/2026 às 09:30" */
export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} às ${formatTime(iso)}`;
}

/** "segunda-feira, 12 de outubro, 09:30" — leitura completa para o leitor de tela. */
export function spokenDateTime(iso: string): string {
  return `${formatDateLong(iso)}, ${formatTime(iso)}`;
}

/** Duração em minutos → "1 h 30 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** Data local `YYYY-MM-DD` de hoje + `offsetDays`, no fuso da unidade. */
export function localDateString(offsetDays = 0, from: Date = new Date()): string {
  const base = new Date(from.getTime() + offsetDays * 24 * 60 * 60 * 1000);
  const [d, m, y] = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(base)
    .split('/');
  return `${y}-${m}-${d}`;
}

/** Rótulo longo de uma data local `YYYY-MM-DD` (ex.: "segunda-feira, 12 de outubro"). */
export function localDateLabel(date: string): string {
  return formatDateLong(`${date}T12:00:00-03:00`);
}
