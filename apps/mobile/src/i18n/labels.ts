import type {
  FuelType,
  OrderStatus,
  ProductCategory,
  ServiceCategory,
  VehicleCategory,
  WorkOrderStatus,
} from '@autocenter/contracts';

export const VEHICLE_CATEGORY_LABEL: Record<VehicleCategory, string> = {
  MOTO: 'Moto',
  HATCH: 'Hatch',
  SEDAN: 'Sedan',
  SUV: 'SUV',
  PICKUP: 'Picape',
  VAN: 'Van',
};

export const FUEL_LABEL: Record<FuelType, string> = {
  GASOLINA: 'Gasolina',
  ETANOL: 'Etanol',
  FLEX: 'Flex',
  DIESEL: 'Diesel',
  ELETRICO: 'Elétrico',
  HIBRIDO: 'Híbrido',
  GNV: 'GNV',
};

export const SERVICE_CATEGORY_LABEL: Record<ServiceCategory, string> = {
  LAVAGEM: 'Lavagem',
  ESTETICA: 'Estética',
  MECANICA: 'Mecânica',
  PNEUS_ALINHAMENTO: 'Pneus e alinhamento',
  ELETRICA: 'Elétrica',
  REVISAO: 'Revisão',
  OUTROS: 'Outros',
};

export const PRODUCT_CATEGORY_LABEL: Record<ProductCategory, string> = {
  OLEO: 'Óleo',
  ADITIVO: 'Aditivo',
  LIMPEZA: 'Limpeza',
  ACESSORIOS: 'Acessórios',
  PNEUS: 'Pneus',
  BATERIAS: 'Baterias',
  ILUMINACAO: 'Iluminação',
  FILTROS: 'Filtros',
  FREIOS: 'Freios',
  OUTROS: 'Outros',
};

export const WORK_ORDER_STATUS_LABEL: Record<WorkOrderStatus, string> = {
  OPEN: 'Aberta',
  AWAITING_APPROVAL: 'Aguardando sua aprovação',
  IN_PROGRESS: 'Em andamento',
  READY: 'Pronta para retirada',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelada',
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'Aguardando pagamento',
  CONFIRMED: 'Pagamento confirmado',
  PREPARING: 'Em separação',
  READY_FOR_PICKUP: 'Pronto para retirada',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
  EXPIRED: 'Expirado',
};

/** Mesmos estados da OS, escritos para a equipe (o cliente lê "sua aprovação"). */
export const STAFF_WORK_ORDER_STATUS_LABEL: Record<WorkOrderStatus, string> = {
  OPEN: 'Aberta',
  AWAITING_APPROVAL: 'Aguardando aprovação do cliente',
  IN_PROGRESS: 'Em andamento',
  READY: 'Pronta para retirada',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelada',
};
