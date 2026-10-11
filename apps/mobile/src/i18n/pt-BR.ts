/** Textos do app (RNF-10). Chaves de erro espelham os `code` estáveis da API. */
export const ptBR = {
  common: {
    back: 'Voltar',
    retry: 'Tentar novamente',
    loading: 'Carregando',
    offline: 'Sem conexão. Mostrando dados salvos no aparelho.',
  },
  errors: {
    UNKNOWN: 'Algo deu errado. Tente novamente.',
    NETWORK: 'Sem conexão. Conecte-se para continuar.',
    VALIDATION_ERROR: 'Confira os dados informados.',
    INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
    RATE_LIMITED: 'Muitas tentativas. Aguarde alguns instantes.',
    SLOT_UNAVAILABLE: 'Esse horário não está mais disponível.',
    INSUFFICIENT_STOCK: 'Estoque insuficiente para essa quantidade.',
    CANCEL_WINDOW_CLOSED: 'Fora do prazo de cancelamento. Entre em contato com a loja.',
  },
  status: {
    SCHEDULED: 'Agendado',
    CONFIRMED: 'Confirmado',
    CHECKED_IN: 'Veículo recebido',
    IN_PROGRESS: 'Em andamento',
    AWAITING_APPROVAL: 'Aguardando aprovação',
    READY: 'Pronto',
    DELIVERED: 'Entregue',
    COMPLETED: 'Concluído',
    CANCELLED: 'Cancelado',
    NO_SHOW: 'Não compareceu',
  },
} as const;

export type ErrorCode = keyof typeof ptBR.errors;

/** Mensagem pt-BR para o `code` da API; nunca depende do texto vindo do servidor. */
export function errorMessage(code: string | undefined): string {
  if (code && code in ptBR.errors) return ptBR.errors[code as ErrorCode];
  return ptBR.errors.UNKNOWN;
}
