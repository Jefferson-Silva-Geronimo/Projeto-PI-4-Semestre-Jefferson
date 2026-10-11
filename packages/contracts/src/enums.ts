export const USER_ROLES = ['CLIENTE', 'ADMIN', 'ATENDENTE', 'TECNICO'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const VEHICLE_CATEGORIES = ['MOTO', 'HATCH', 'SEDAN', 'SUV', 'PICKUP', 'VAN'] as const;
export type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number];

export const FUEL_TYPES = [
  'GASOLINA',
  'ETANOL',
  'FLEX',
  'DIESEL',
  'ELETRICO',
  'HIBRIDO',
  'GNV',
] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export const SERVICE_CATEGORIES = [
  'LAVAGEM',
  'ESTETICA',
  'MECANICA',
  'PNEUS_ALINHAMENTO',
  'ELETRICA',
  'REVISAO',
  'OUTROS',
] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const BAY_TYPES = ['WASH', 'LIFT', 'ALIGNMENT', 'GENERAL'] as const;
export type BayType = (typeof BAY_TYPES)[number];
