import type {
  BayType,
  Prisma,
  PrismaClient,
  ProductCategory,
  ServiceCategory,
  VehicleCategory,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

export interface SeedOptions {
  /** E-mail/senha do admin inicial; sem eles o admin não é criado. */
  adminEmail?: string;
  adminPassword?: string;
  adminName?: string;
  bcryptCost: number;
  /** Equipe e clientes de teste (somente desenvolvimento). */
  devData?: boolean;
  log?: (message: string) => void;
}

export const DEFAULT_SETTINGS: Record<string, Prisma.InputJsonValue> = {
  slotStepMinutes: 30,
  bufferMinutes: 10,
  leadTimeMinutes: 60,
  bookingHorizonDays: 30,
  cancelWindowHours: 2,
  noShowGraceMinutes: 30,
  maxActiveAppointments: 5,
  orderTtlMinutes: 30,
  maxDiscountPercentAttendant: 10,
  approvalReminderMinutes: 15,
  timezone: 'America/Sao_Paulo',
};

const BAYS: { name: string; type: BayType; sortOrder: number }[] = [
  { name: 'Lavagem 1', type: 'WASH', sortOrder: 1 },
  { name: 'Lavagem 2', type: 'WASH', sortOrder: 2 },
  { name: 'Lavagem 3', type: 'WASH', sortOrder: 3 },
  { name: 'Elevador 1', type: 'LIFT', sortOrder: 4 },
  { name: 'Elevador 2', type: 'LIFT', sortOrder: 5 },
  { name: 'Alinhamento', type: 'ALIGNMENT', sortOrder: 6 },
  { name: 'Box geral', type: 'GENERAL', sortOrder: 7 },
];

// weekday: 0 = domingo ... 6 = sábado
const BUSINESS_HOURS = [
  { weekday: 0, isOpen: false, opensAt: '00:00', closesAt: '00:00' },
  ...[1, 2, 3, 4, 5].map((weekday) => ({
    weekday,
    isOpen: true,
    opensAt: '08:00',
    closesAt: '18:00',
    breakStartsAt: '12:00',
    breakEndsAt: '13:00',
  })),
  { weekday: 6, isOpen: true, opensAt: '08:00', closesAt: '14:00' },
];

type PriceCell = [priceInReais: number, durationMinutes: number] | null;

interface ServiceSeed {
  name: string;
  description: string;
  includes: string[];
  category: ServiceCategory;
  bayType: BayType;
  warrantyDays: number;
  reminderDays?: number;
  reminderKm?: number;
  /** MOTO, HATCH, SEDAN, SUV, PICKUP, VAN */
  prices: PriceCell[];
}

const CATEGORY_ORDER: VehicleCategory[] = ['MOTO', 'HATCH', 'SEDAN', 'SUV', 'PICKUP', 'VAN'];

// Valores de exemplo para teste, não tabela real (B13).
const SERVICES: ServiceSeed[] = [
  {
    name: 'Lavagem simples',
    description: 'Lavagem externa com secagem.',
    includes: ['Lavagem externa', 'Secagem', 'Pretinho nos pneus'],
    category: 'LAVAGEM',
    bayType: 'WASH',
    warrantyDays: 0,
    prices: [
      [30, 30],
      [40, 30],
      [50, 30],
      [60, 30],
      [70, 60],
      [80, 60],
    ],
  },
  {
    name: 'Lavagem completa + cera',
    description: 'Lavagem externa e interna com aplicação de cera.',
    includes: ['Lavagem externa e interna', 'Aspiração', 'Cera', 'Vidros'],
    category: 'LAVAGEM',
    bayType: 'WASH',
    warrantyDays: 0,
    prices: [
      [60, 60],
      [90, 60],
      [110, 90],
      [130, 90],
      [150, 120],
      [170, 120],
    ],
  },
  {
    name: 'Higienização interna',
    description: 'Limpeza profunda de bancos, carpetes e teto.',
    includes: ['Bancos', 'Carpetes', 'Teto', 'Painel'],
    category: 'ESTETICA',
    bayType: 'WASH',
    warrantyDays: 0,
    prices: [null, [220, 150], [250, 150], [290, 180], [320, 180], [360, 210]],
  },
  {
    name: 'Troca de óleo e filtro',
    description: 'Troca do óleo do motor e do filtro de óleo.',
    includes: ['Óleo do motor', 'Filtro de óleo', 'Checagem de níveis'],
    category: 'MECANICA',
    bayType: 'LIFT',
    warrantyDays: 90,
    reminderDays: 180,
    reminderKm: 10000,
    prices: [
      [80, 30],
      [120, 60],
      [130, 60],
      [150, 60],
      [170, 60],
      [190, 90],
    ],
  },
  {
    name: 'Alinhamento e balanceamento',
    description: 'Alinhamento da direção e balanceamento das rodas.',
    includes: ['Alinhamento', 'Balanceamento das 4 rodas'],
    category: 'PNEUS_ALINHAMENTO',
    bayType: 'ALIGNMENT',
    warrantyDays: 30,
    prices: [null, [140, 60], [150, 60], [180, 90], [200, 90], [220, 90]],
  },
  {
    name: 'Revisão de freios',
    description: 'Inspeção e ajuste do sistema de freios.',
    includes: ['Pastilhas', 'Discos', 'Fluido de freio'],
    category: 'REVISAO',
    bayType: 'LIFT',
    warrantyDays: 90,
    prices: [null, [180, 90], [190, 90], [220, 120], [240, 120], [260, 120]],
  },
];

const PRODUCTS: {
  sku: string;
  name: string;
  description: string;
  brand?: string;
  category: ProductCategory;
  priceInCents: number;
  stock: number;
  minStock: number;
  fitments?: { make: string; model?: string; yearFrom?: number; yearTo?: number }[];
}[] = [
  {
    sku: 'OLEO-5W30',
    name: 'Óleo 5W30 sintético 1L',
    description: 'Óleo sintético 5W30.',
    brand: 'Genérico',
    category: 'OLEO',
    priceInCents: 4500,
    stock: 40,
    minStock: 10,
  },
  {
    sku: 'OLEO-5W40',
    name: 'Óleo 5W40 sintético 1L',
    description: 'Óleo sintético 5W40.',
    brand: 'Genérico',
    category: 'OLEO',
    priceInCents: 5200,
    stock: 30,
    minStock: 10,
  },
  {
    sku: 'FILTRO-OLEO-A',
    name: 'Filtro de óleo universal',
    description: 'Filtro de óleo.',
    category: 'FILTROS',
    priceInCents: 3200,
    stock: 25,
    minStock: 5,
    fitments: [{ make: 'Fiat' }, { make: 'Volkswagen' }],
  },
  {
    sku: 'ADITIVO-RAD',
    name: 'Aditivo para radiador 1L',
    description: 'Aditivo concentrado.',
    category: 'ADITIVO',
    priceInCents: 2800,
    stock: 20,
    minStock: 5,
  },
  {
    sku: 'SHAMPOO-AUTO',
    name: 'Shampoo automotivo 500ml',
    description: 'Shampoo neutro.',
    category: 'LIMPEZA',
    priceInCents: 2200,
    stock: 30,
    minStock: 5,
  },
  {
    sku: 'CERA-LIQ',
    name: 'Cera líquida 300ml',
    description: 'Cera de carnaúba.',
    category: 'LIMPEZA',
    priceInCents: 3900,
    stock: 18,
    minStock: 4,
  },
  {
    sku: 'PANO-MICRO',
    name: 'Pano de microfibra',
    description: 'Pano de microfibra 40x40.',
    category: 'ACESSORIOS',
    priceInCents: 1500,
    stock: 60,
    minStock: 10,
  },
  {
    sku: 'LAMP-H7',
    name: 'Lâmpada H7 (par)',
    description: 'Par de lâmpadas H7.',
    category: 'ILUMINACAO',
    priceInCents: 6900,
    stock: 15,
    minStock: 4,
  },
  {
    sku: 'PALHETA-20',
    name: 'Palheta limpador 20"',
    description: 'Palheta universal.',
    category: 'ACESSORIOS',
    priceInCents: 3500,
    stock: 22,
    minStock: 5,
    fitments: [{ make: 'Chevrolet', model: 'Onix', yearFrom: 2013 }],
  },
];

export async function runSeed(prisma: PrismaClient, options: SeedOptions): Promise<void> {
  const log = options.log ?? (() => undefined);

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    // Não sobrescreve valores já ajustados pelo administrador.
    await prisma.setting.upsert({ where: { key }, update: {}, create: { key, value } });
  }

  for (const bay of BAYS) {
    await prisma.bay.upsert({ where: { name: bay.name }, update: {}, create: bay });
  }

  for (const hour of BUSINESS_HOURS) {
    await prisma.businessHour.upsert({
      where: { weekday: hour.weekday },
      update: {},
      create: hour,
    });
  }

  for (const seed of SERVICES) {
    let service = await prisma.service.findFirst({ where: { name: seed.name } });
    service ??= await prisma.service.create({
      data: {
        name: seed.name,
        description: seed.description,
        includes: seed.includes,
        category: seed.category,
        bayType: seed.bayType,
        warrantyDays: seed.warrantyDays,
        reminderDays: seed.reminderDays,
        reminderKm: seed.reminderKm,
      },
    });
    for (const [index, cell] of seed.prices.entries()) {
      const vehicleCategory = CATEGORY_ORDER[index];
      if (!cell || !vehicleCategory) continue;
      await prisma.servicePrice.upsert({
        where: { serviceId_vehicleCategory: { serviceId: service.id, vehicleCategory } },
        update: {},
        create: {
          serviceId: service.id,
          vehicleCategory,
          priceInCents: cell[0] * 100,
          durationMinutes: cell[1],
        },
      });
    }
  }

  for (const { fitments, ...product } of PRODUCTS) {
    const existing = await prisma.product.findUnique({ where: { sku: product.sku } });
    if (existing) continue;
    await prisma.product.create({
      data: { ...product, ...(fitments ? { fitments: { create: fitments } } : {}) },
    });
  }

  if (options.adminEmail && options.adminPassword) {
    const email = options.adminEmail.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
      await prisma.user.create({
        data: {
          name: options.adminName ?? 'Administrador',
          email,
          passwordHash: await bcrypt.hash(options.adminPassword, options.bcryptCost),
          role: 'ADMIN',
        },
      });
      log(`Administrador criado: ${email}`);
    }
  } else {
    log('SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD ausentes: administrador não criado.');
  }

  if (options.devData) {
    const people: { name: string; email: string; role: 'ATENDENTE' | 'TECNICO' | 'CLIENTE' }[] = [
      { name: 'Atendente Teste', email: 'atendente@autocenter.dev', role: 'ATENDENTE' },
      { name: 'Técnico Um', email: 'tecnico1@autocenter.dev', role: 'TECNICO' },
      { name: 'Técnico Dois', email: 'tecnico2@autocenter.dev', role: 'TECNICO' },
      { name: 'Cliente Um', email: 'cliente1@autocenter.dev', role: 'CLIENTE' },
      { name: 'Cliente Dois', email: 'cliente2@autocenter.dev', role: 'CLIENTE' },
      { name: 'Cliente Três', email: 'cliente3@autocenter.dev', role: 'CLIENTE' },
    ];
    const passwordHash = await bcrypt.hash('autocenter-dev-123', options.bcryptCost);
    for (const person of people) {
      await prisma.user.upsert({
        where: { email: person.email },
        update: {},
        create: { ...person, passwordHash, phone: '11999990000' },
      });
    }
    log('Dados de desenvolvimento criados (senha: autocenter-dev-123).');
  }
}
