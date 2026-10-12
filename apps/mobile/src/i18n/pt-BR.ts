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
    NOT_IMPLEMENTED: 'Esta função ainda não está disponível.',
    INVALID_SIGNATURE: 'Não foi possível validar a requisição.',
    NETWORK: 'Sem conexão. Conecte-se para continuar.',
    VALIDATION_ERROR: 'Confira os dados informados.',
    INVALID_JSON: 'Não foi possível enviar os dados. Tente novamente.',
    PAYLOAD_TOO_LARGE: 'Os dados enviados são grandes demais.',
    RATE_LIMITED: 'Muitas tentativas. Aguarde alguns instantes.',
    NOT_FOUND: 'Não encontramos o que você procura.',
    ROUTE_NOT_FOUND: 'Recurso não encontrado.',
    CONFLICT: 'Esse registro já existe.',
    CONCURRENT_UPDATE: 'Outra pessoa alterou isso agora. Tente novamente.',
    // Acesso
    UNAUTHORIZED: 'Sua sessão terminou. Entre novamente.',
    TOKEN_EXPIRED: 'Sua sessão expirou. Entre novamente.',
    TOKEN_REUSED: 'Sua sessão foi encerrada por segurança. Entre novamente.',
    INVALID_REFRESH_TOKEN: 'Sua sessão terminou. Entre novamente.',
    FORBIDDEN: 'Você não tem permissão para esta ação.',
    INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
    EMAIL_IN_USE: 'Este e-mail já está em uso.',
    EMAIL_NOT_FOUND: 'Não encontramos uma conta com este e-mail.',
    INVALID_RESET_TOKEN: 'O link de redefinição é inválido ou expirou. Peça um novo.',
    INVALID_CURRENT_PASSWORD: 'A senha informada está incorreta.',
    ACCOUNT_HAS_OPEN_ACTIVITY:
      'Conclua ou cancele agendamentos, ordens de serviço e pedidos em aberto antes de excluir a conta.',
    LAST_ADMIN: 'Não é possível remover o último administrador ativo.',
    // Veículos
    PLATE_ALREADY_REGISTERED: 'Você já cadastrou um veículo com essa placa.',
    ODOMETER_DECREASE: 'A quilometragem não pode diminuir sem uma justificativa.',
    VEHICLE_HAS_OPEN_ACTIVITY: 'O veículo tem agendamento ou ordem de serviço em aberto.',
    // Agenda
    SLOT_UNAVAILABLE: 'Esse horário não está mais disponível.',
    VEHICLE_BUSY: 'Este veículo já tem um agendamento nesse horário.',
    INCOMPATIBLE_SERVICES: 'Esses serviços usam estruturas diferentes. Agende-os separadamente.',
    SERVICE_NOT_AVAILABLE_FOR_VEHICLE: 'Um dos serviços não está disponível para este veículo.',
    TOO_MANY_ACTIVE_APPOINTMENTS: 'Você atingiu o limite de agendamentos ativos.',
    CANCEL_WINDOW_CLOSED: 'Fora do prazo de cancelamento. Entre em contato com a loja.',
    NO_SHOW_TOO_EARLY: 'O agendamento ainda não começou.',
    STORE_CLOSED: 'A loja está fechada hoje.',
    NO_CAPACITY_TODAY: 'Não há capacidade para atender hoje.',
    INVALID_APPOINTMENT_TRANSITION:
      'Essa ação não é permitida para a situação atual do agendamento.',
    // Ordem de serviço
    INVALID_WORK_ORDER_TRANSITION:
      'Essa ação não é permitida para a situação atual da ordem de serviço.',
    WORK_ORDER_NOT_EDITABLE: 'A ordem de serviço não pode mais ser alterada.',
    WORK_ORDER_HAS_PAYMENTS: 'Estorne os pagamentos antes de cancelar a ordem de serviço.',
    PENDING_APPROVALS: 'Existem itens aguardando a aprovação do cliente.',
    APPROVAL_NOT_PENDING: 'Este item não está aguardando aprovação.',
    PAYMENT_REQUIRED: 'Receba o pagamento antes de entregar o veículo.',
    AMOUNT_EXCEEDS_BALANCE: 'O valor é maior que o saldo da ordem de serviço.',
    DISCOUNT_LIMIT_EXCEEDED: 'Desconto acima do limite permitido para o seu perfil.',
    DISCOUNT_EXCEEDS_TOTAL: 'O desconto não pode ser maior que o total da ordem de serviço.',
    INVALID_PAYMENT_TRANSITION: 'Essa ação não é permitida para este pagamento.',
    // Loja
    INSUFFICIENT_STOCK: 'Estoque insuficiente para essa quantidade.',
    QUANTITY_LIMIT_EXCEEDED: 'O limite é de 99 unidades por produto.',
    EMPTY_CART: 'Seu carrinho está vazio.',
    PRODUCT_UNAVAILABLE: 'Um dos produtos não está mais disponível.',
    ORDER_EXPIRED: 'O prazo para pagar este pedido terminou.',
    ORDER_NOT_PENDING: 'Este pedido não aguarda pagamento.',
    INVALID_ORDER_TRANSITION: 'Essa ação não é permitida para a situação atual do pedido.',
    PAYMENT_NOT_CONFIGURED: 'O pagamento online ainda não está disponível.',
    PAYMENT_GATEWAY_ERROR: 'Não foi possível iniciar o pagamento. Tente novamente.',
    // Cadastros
    SERVICE_HAS_HISTORY: 'O serviço possui histórico e não pode ser excluído. Inative-o.',
    PRODUCT_HAS_HISTORY: 'O produto possui histórico e não pode ser excluído. Inative-o.',
    BAY_HAS_HISTORY: 'O box possui histórico e não pode ser excluído. Inative-o.',
    SKU_IN_USE: 'Já existe um produto com esse SKU.',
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
