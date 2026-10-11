import type {
  AvailabilityQuery,
  CreateAppointmentInput,
  ListMyAppointmentsQuery,
  Settings,
  StaffAgendaQuery,
  StaffAppointmentStatusInput,
  StaffCreateAppointmentInput,
} from '@autocenter/contracts';
import type { BayType, BusinessHour, Prisma, PrismaClient } from '@prisma/client';
import { DateTime } from 'luxon';
import type { SettingsService } from '../../config/settings.js';
import { recordAudit } from '../../shared/audit.js';
import { AppError } from '../../shared/errors/AppError.js';
import { pageArgs, toPaginated } from '../../shared/pagination.js';
import { withRetry } from '../../shared/retry.js';
import { type AppointmentState, assertAppointmentTransition } from '../../shared/state-machines.js';
import { atLocalTime, localDayStart, toLocalDate, weekdayIndex } from '../../shared/time.js';
import {
  type BayAvailability,
  type Interval,
  computeSlots,
  earliestStart,
  pickBay,
  roundUpToStep,
} from './slots.js';

type Client = PrismaClient | Prisma.TransactionClient;

export interface Actor {
  id: string;
  role: 'CLIENTE' | 'ADMIN' | 'ATENDENTE' | 'TECNICO';
}

const ACTIVE_STATUSES: AppointmentState[] = ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'];
const NO_SHOW_LIMIT = 3;
const NO_SHOW_WINDOW_DAYS = 90;
const STAFF_HORIZON_DAYS = 365;

const appointmentInclude = {
  items: true,
  vehicle: { select: { id: true, plate: true, make: true, model: true, color: true } },
  bay: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true, phone: true } },
} satisfies Prisma.AppointmentInclude;

type AppointmentRow = Prisma.AppointmentGetPayload<{ include: typeof appointmentInclude }>;

function toClientDto(row: AppointmentRow) {
  // O cliente nunca vê o box (BR-06).
  const { bay: _bay, customer: _customer, createdById: _by, source: _source, ...rest } = row;
  return rest;
}

function toStaffDto(row: AppointmentRow) {
  const { createdById: _by, ...rest } = row;
  return rest;
}

const isStaff = (actor: Actor) => actor.role === 'ATENDENTE' || actor.role === 'ADMIN';

function isOverlapViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, message } = error as { code?: string; message?: string };
  return code === '23P01' || (message?.includes('appointments_no_overlap') ?? false);
}

export interface SchedulingDeps {
  prisma: PrismaClient;
  settings: SettingsService;
  now?: () => Date;
}

export function createSchedulingService({
  prisma,
  settings,
  now = () => new Date(),
}: SchedulingDeps) {
  const slotUnavailable = () =>
    new AppError('Esse horário não está mais disponível.', 409, 'SLOT_UNAVAILABLE');

  /** Veículo + serviços do agendamento com preço e duração da categoria (BR-02/03/04). */
  async function resolveBooking(
    client: Client,
    vehicleId: string,
    serviceIds: string[],
    ownerId: string | null,
    config: Settings,
  ) {
    const vehicle = await client.vehicle.findFirst({
      where: { id: vehicleId, archivedAt: null, ...(ownerId ? { userId: ownerId } : {}) },
    });
    if (!vehicle) throw new AppError('Veículo não encontrado.', 404, 'NOT_FOUND');

    const services = await client.service.findMany({
      where: { id: { in: serviceIds }, active: true },
      include: { prices: { where: { vehicleCategory: vehicle.category } } },
    });
    if (services.length !== serviceIds.length) {
      throw new AppError('Serviço não encontrado.', 404, 'NOT_FOUND');
    }
    if (services.some((service) => service.prices.length === 0)) {
      throw new AppError(
        'Um dos serviços não está disponível para esta categoria de veículo.',
        422,
        'SERVICE_NOT_AVAILABLE_FOR_VEHICLE',
      );
    }
    const bayTypes = new Set(services.map((service) => service.bayType));
    if (bayTypes.size > 1) {
      throw new AppError(
        'Esses serviços usam estruturas diferentes. Agende-os separadamente.',
        422,
        'INCOMPATIBLE_SERVICES',
      );
    }

    const items = serviceIds.map((id) => {
      const service = services.find((s) => s.id === id)!;
      const price = service.prices[0]!;
      return {
        serviceId: service.id,
        serviceName: service.name,
        priceInCents: price.priceInCents,
        durationMinutes: price.durationMinutes,
      };
    });
    const rawMinutes = items.reduce((sum, item) => sum + item.durationMinutes, 0);

    return {
      vehicle,
      items,
      bayType: services[0]!.bayType,
      durationMinutes: roundUpToStep(rawMinutes, config.slotStepMinutes),
      totalInCents: items.reduce((sum, item) => sum + item.priceInCents, 0),
    };
  }

  function windowsFor(hour: BusinessHour, dayStart: DateTime): Interval[] {
    const opens = atLocalTime(dayStart, hour.opensAt);
    const closes = atLocalTime(dayStart, hour.closesAt);
    if (hour.breakStartsAt && hour.breakEndsAt) {
      return [
        { start: opens, end: atLocalTime(dayStart, hour.breakStartsAt) },
        { start: atLocalTime(dayStart, hour.breakEndsAt), end: closes },
      ];
    }
    return [{ start: opens, end: closes }];
  }

  /** Disponibilidade do dia por box (B7 passos 3–5); `null` quando a unidade está fechada. */
  async function loadDay(
    client: Client,
    params: {
      date: string;
      excludeId?: string;
      zone: string;
      bayType: BayType;
      bufferMinutes: number;
      vehicleId: string;
    },
  ) {
    const dayStart = localDayStart(params.date, params.zone);
    const hour = await client.businessHour.findUnique({
      where: { weekday: weekdayIndex(dayStart) },
    });
    if (!hour || !hour.isOpen) return null;

    const exceptions = await client.scheduleException.findMany({
      where: { date: new Date(`${params.date}T00:00:00Z`) },
    });
    const unitException = exceptions.find((e) => e.bayId === null);
    if (unitException?.closed) return null;

    const specialWindow = (e: { opensAt: string | null; closesAt: string | null }): Interval[] =>
      e.opensAt && e.closesAt
        ? [{ start: atLocalTime(dayStart, e.opensAt), end: atLocalTime(dayStart, e.closesAt) }]
        : [];
    const unitWindows = unitException ? specialWindow(unitException) : windowsFor(hour, dayStart);

    const bays = await client.bay.findMany({
      where: { active: true, type: params.bayType },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    const horizon = {
      start: new Date(dayStart.minus({ minutes: params.bufferMinutes }).toMillis()),
      end: new Date(dayStart.plus({ days: 1, minutes: params.bufferMinutes }).toMillis()),
    };
    const appointments = await client.appointment.findMany({
      where: {
        status: { in: ACTIVE_STATUSES },
        ...(params.excludeId ? { id: { not: params.excludeId } } : {}),
        startsAt: { lt: horizon.end },
        endsAt: { gt: horizon.start },
        OR: [{ bayId: { in: bays.map((b) => b.id) } }, { vehicleId: params.vehicleId }],
      },
      select: { bayId: true, vehicleId: true, startsAt: true, endsAt: true },
    });

    const availability: BayAvailability[] = [];
    for (const bay of bays) {
      const own = exceptions.find((e) => e.bayId === bay.id);
      if (own?.closed) continue;
      availability.push({
        bayId: bay.id,
        sortOrder: bay.sortOrder,
        windows: own ? specialWindow(own) : unitWindows,
        busy: appointments
          .filter((a) => a.bayId === bay.id)
          .map((a) => ({ start: a.startsAt, end: a.endsAt })),
      });
    }

    return {
      dayStart: dayStart.toJSDate(),
      bays: availability,
      vehicleBusy: appointments
        .filter((a) => a.vehicleId === params.vehicleId)
        .map((a) => ({ start: a.startsAt, end: a.endsAt })),
    };
  }

  function slotWindowFor(actor: Actor, config: Settings) {
    const current = now();
    const leadMinutes = isStaff(actor) ? 0 : config.leadTimeMinutes;
    const horizonDays = isStaff(actor) ? STAFF_HORIZON_DAYS : config.bookingHorizonDays;
    return {
      earliest: new Date(current.getTime() + leadMinutes * 60_000),
      latest: new Date(current.getTime() + horizonDays * 24 * 60 * 60_000),
    };
  }

  async function getAvailability(actor: Actor, query: AvailabilityQuery) {
    const config = await settings.get();
    const booking = await resolveBooking(
      prisma,
      query.vehicleId,
      query.serviceIds,
      isStaff(actor) ? null : actor.id,
      config,
    );
    const day = await loadDay(prisma, {
      date: query.date,
      zone: config.timezone,
      bayType: booking.bayType,
      bufferMinutes: config.bufferMinutes,
      vehicleId: booking.vehicle.id,
    });

    const slots = day
      ? computeSlots({
          bays: day.bays,
          durationMinutes: booking.durationMinutes,
          stepMinutes: config.slotStepMinutes,
          bufferMinutes: config.bufferMinutes,
          dayStart: day.dayStart,
          vehicleBusy: day.vehicleBusy,
          ...slotWindowFor(actor, config),
        })
      : [];

    return {
      date: query.date,
      durationMinutes: booking.durationMinutes,
      totalInCents: booking.totalInCents,
      slots: slots.map((slot) => slot.toISOString()),
    };
  }

  async function createFor(
    actor: Actor,
    customerId: string,
    input: CreateAppointmentInput,
    source: 'APP' | 'COUNTER' | 'PHONE',
  ) {
    const config = await settings.get();
    const startsAt = new Date(input.startsAt);
    const staff = isStaff(actor);

    try {
      const created = await withRetry(() =>
        prisma.$transaction(
          async (tx) => {
            const booking = await resolveBooking(
              tx,
              input.vehicleId,
              input.serviceIds,
              customerId,
              config,
            );
            const endsAt = new Date(startsAt.getTime() + booking.durationMinutes * 60_000);

            // BR-07: o mesmo veículo não pode ter dois agendamentos ativos sobrepostos.
            const vehicleConflict = await tx.appointment.count({
              where: {
                vehicleId: booking.vehicle.id,
                status: { in: ACTIVE_STATUSES },
                startsAt: { lt: endsAt },
                endsAt: { gt: startsAt },
              },
            });
            if (vehicleConflict > 0) {
              throw new AppError(
                'Este veículo já tem um agendamento nesse horário.',
                409,
                'VEHICLE_BUSY',
              );
            }

            // BR-08: limite de agendamentos futuros ativos por cliente.
            const activeCount = await tx.appointment.count({
              where: {
                customerId,
                status: { in: ACTIVE_STATUSES },
                startsAt: { gte: now() },
              },
            });
            if (activeCount >= config.maxActiveAppointments) {
              throw new AppError(
                'Você atingiu o limite de agendamentos ativos.',
                409,
                'TOO_MANY_ACTIVE_APPOINTMENTS',
                { limit: config.maxActiveAppointments },
              );
            }

            const day = await loadDay(tx, {
              date: toLocalDate(startsAt, config.timezone),
              zone: config.timezone,
              bayType: booking.bayType,
              bufferMinutes: config.bufferMinutes,
              vehicleId: booking.vehicle.id,
            });
            if (!day) throw slotUnavailable();

            const valid = computeSlots({
              bays: day.bays,
              durationMinutes: booking.durationMinutes,
              stepMinutes: config.slotStepMinutes,
              bufferMinutes: config.bufferMinutes,
              dayStart: day.dayStart,
              vehicleBusy: day.vehicleBusy,
              ...slotWindowFor(actor, config),
            });
            if (!valid.some((slot) => slot.getTime() === startsAt.getTime())) {
              throw slotUnavailable();
            }

            const bay = pickBay(day.bays, startsAt, booking.durationMinutes, config.bufferMinutes);
            if (!bay) throw slotUnavailable();

            // Cliente reincidente em no-show precisa de confirmação da equipe (BR-08).
            let status: AppointmentState = 'CONFIRMED';
            if (!staff) {
              const since = new Date(now().getTime() - NO_SHOW_WINDOW_DAYS * 24 * 60 * 60_000);
              const noShows = await tx.appointment.count({
                where: { customerId, status: 'NO_SHOW', startsAt: { gte: since } },
              });
              if (noShows >= NO_SHOW_LIMIT) status = 'SCHEDULED';
            }

            return tx.appointment.create({
              data: {
                customerId,
                vehicleId: booking.vehicle.id,
                bayId: bay.bayId,
                source,
                startsAt,
                endsAt,
                durationMinutes: booking.durationMinutes,
                totalInCents: booking.totalInCents,
                status,
                notes: input.notes,
                createdById: staff ? actor.id : null,
                items: { create: booking.items },
              },
              include: appointmentInclude,
            });
          },
          { isolationLevel: 'Serializable' },
        ),
      );
      return created;
    } catch (error) {
      if (isOverlapViolation(error)) throw slotUnavailable();
      throw error;
    }
  }

  async function create(actor: Actor, input: CreateAppointmentInput) {
    return toClientDto(await createFor(actor, actor.id, input, 'APP'));
  }

  async function createByStaff(actor: Actor, input: StaffCreateAppointmentInput) {
    const { customerId, source, ...rest } = input;
    const customer = await prisma.user.findFirst({
      where: { id: customerId, role: 'CLIENTE', deletedAt: null, active: true },
      select: { id: true },
    });
    if (!customer) throw new AppError('Cliente não encontrado.', 404, 'NOT_FOUND');
    return toStaffDto(await createFor(actor, customerId, rest, source));
  }

  async function listMine(customerId: string, query: ListMyAppointmentsQuery) {
    const current = now();
    const where: Prisma.AppointmentWhereInput = {
      customerId,
      ...(query.scope === 'upcoming'
        ? { status: { in: ACTIVE_STATUSES }, endsAt: { gte: current } }
        : query.scope === 'past'
          ? { OR: [{ endsAt: { lt: current } }, { status: { notIn: ACTIVE_STATUSES } }] }
          : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        include: appointmentInclude,
        orderBy: [{ startsAt: query.scope === 'upcoming' ? 'asc' : 'desc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.appointment.count({ where }),
    ]);
    return toPaginated(rows.map(toClientDto), total, query);
  }

  async function getMine(customerId: string, id: string) {
    const row = await prisma.appointment.findFirst({
      where: { id, customerId },
      include: appointmentInclude,
    });
    if (!row) throw new AppError('Agendamento não encontrado.', 404, 'NOT_FOUND');
    return toClientDto(row);
  }

  async function cancelMine(customerId: string, id: string, reason?: string) {
    const config = await settings.get();
    const row = await prisma.appointment.findFirst({ where: { id, customerId } });
    if (!row) throw new AppError('Agendamento não encontrado.', 404, 'NOT_FOUND');

    assertAppointmentTransition(row.status, 'CANCELLED');

    const limit = new Date(row.startsAt.getTime() - config.cancelWindowHours * 60 * 60_000);
    if (now() > limit) {
      throw new AppError(
        'O prazo para cancelar pelo app terminou. Entre em contato com a loja.',
        409,
        'CANCEL_WINDOW_CLOSED',
        { storePhone: config.storePhone },
      );
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: now(), cancelReason: reason },
      include: appointmentInclude,
    });
    return toClientDto(updated);
  }

  /**
   * RF-AGE-05: remarca mantendo os serviços. É uma única transação: o horário antigo só é
   * liberado se o novo for aceito (não há momento sem agendamento).
   */
  async function reschedule(actor: Actor, id: string, startsAtIso: string) {
    const config = await settings.get();
    const startsAt = new Date(startsAtIso);
    const staff = isStaff(actor);

    try {
      const updated = await withRetry(() =>
        prisma.$transaction(
          async (tx) => {
            const current = await tx.appointment.findFirst({
              where: { id, ...(staff ? {} : { customerId: actor.id }) },
              include: { items: true },
            });
            if (!current) throw new AppError('Agendamento não encontrado.', 404, 'NOT_FOUND');
            if (current.status !== 'SCHEDULED' && current.status !== 'CONFIRMED') {
              throw new AppError(
                'Só é possível remarcar agendamentos ainda não iniciados.',
                409,
                'INVALID_APPOINTMENT_TRANSITION',
              );
            }
            if (!staff) {
              const limit = new Date(
                current.startsAt.getTime() - config.cancelWindowHours * 60 * 60_000,
              );
              if (now() > limit) {
                throw new AppError(
                  'O prazo para remarcar pelo app terminou. Entre em contato com a loja.',
                  409,
                  'CANCEL_WINDOW_CLOSED',
                  { storePhone: config.storePhone },
                );
              }
            }

            const services = await tx.service.findMany({
              where: { id: { in: current.items.map((item) => item.serviceId) } },
              select: { bayType: true },
            });
            const bayType = services[0]?.bayType;
            if (!bayType) throw new AppError('Serviço não encontrado.', 404, 'NOT_FOUND');

            const endsAt = new Date(startsAt.getTime() + current.durationMinutes * 60_000);
            const vehicleConflict = await tx.appointment.count({
              where: {
                id: { not: id },
                vehicleId: current.vehicleId,
                status: { in: ACTIVE_STATUSES },
                startsAt: { lt: endsAt },
                endsAt: { gt: startsAt },
              },
            });
            if (vehicleConflict > 0) {
              throw new AppError(
                'Este veículo já tem um agendamento nesse horário.',
                409,
                'VEHICLE_BUSY',
              );
            }

            const day = await loadDay(tx, {
              date: toLocalDate(startsAt, config.timezone),
              zone: config.timezone,
              bayType,
              bufferMinutes: config.bufferMinutes,
              vehicleId: current.vehicleId,
              excludeId: id,
            });
            if (!day) throw slotUnavailable();

            const valid = computeSlots({
              bays: day.bays,
              durationMinutes: current.durationMinutes,
              stepMinutes: config.slotStepMinutes,
              bufferMinutes: config.bufferMinutes,
              dayStart: day.dayStart,
              vehicleBusy: day.vehicleBusy,
              ...slotWindowFor(actor, config),
            });
            if (!valid.some((slot) => slot.getTime() === startsAt.getTime())) {
              throw slotUnavailable();
            }
            const bay = pickBay(day.bays, startsAt, current.durationMinutes, config.bufferMinutes);
            if (!bay) throw slotUnavailable();

            return tx.appointment.update({
              where: { id },
              data: { startsAt, endsAt, bayId: bay.bayId },
              include: appointmentInclude,
            });
          },
          { isolationLevel: 'Serializable' },
        ),
      );
      return staff ? toStaffDto(updated) : toClientDto(updated);
    } catch (error) {
      if (isOverlapViolation(error)) throw slotUnavailable();
      throw error;
    }
  }

  async function staffAgenda(query: StaffAgendaQuery) {
    const config = await settings.get();
    const dayStart = localDayStart(query.date, config.timezone);
    const rows = await prisma.appointment.findMany({
      where: {
        startsAt: { gte: dayStart.toJSDate(), lt: dayStart.plus({ days: 1 }).toJSDate() },
        ...(query.bayId ? { bayId: query.bayId } : {}),
      },
      include: appointmentInclude,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    return { date: query.date, data: rows.map(toStaffDto) };
  }

  async function staffGet(id: string) {
    const row = await prisma.appointment.findUnique({ where: { id }, include: appointmentInclude });
    if (!row) throw new AppError('Agendamento não encontrado.', 404, 'NOT_FOUND');
    return toStaffDto(row);
  }

  async function staffSetStatus(
    actor: Actor,
    id: string,
    input: StaffAppointmentStatusInput,
    ip?: string,
  ) {
    const config = await settings.get();
    return prisma.$transaction(async (tx) => {
      const row = await tx.appointment.findUnique({ where: { id } });
      if (!row) throw new AppError('Agendamento não encontrado.', 404, 'NOT_FOUND');

      assertAppointmentTransition(row.status, input.status);

      if (input.status === 'NO_SHOW' && row.startsAt > now()) {
        throw new AppError('O agendamento ainda não começou.', 409, 'NO_SHOW_TOO_EARLY');
      }

      const data: Prisma.AppointmentUpdateInput = { status: input.status };
      if (input.status === 'CANCELLED') {
        const limit = new Date(row.startsAt.getTime() - config.cancelWindowHours * 60 * 60_000);
        data.cancelledAt = now();
        data.cancelReason = input.reason;
        data.lateCancellation = now() > limit;
      }

      const updated = await tx.appointment.update({
        where: { id },
        data,
        include: appointmentInclude,
      });
      await recordAudit(tx, {
        actorId: actor.id,
        action: `APPOINTMENT_${input.status}`,
        entityType: 'Appointment',
        entityId: id,
        before: { status: row.status },
        after: { status: updated.status },
        reason: input.reason,
        ip,
      });
      return toStaffDto(updated);
    });
  }

  /** Job BR-10: CONFIRMED sem check-in após a tolerância vira NO_SHOW. */
  async function markNoShows(client: Client = prisma): Promise<number> {
    const config = await settings.get(client);
    const limit = new Date(now().getTime() - config.noShowGraceMinutes * 60_000);
    const result = await client.appointment.updateMany({
      where: { status: 'CONFIRMED', startsAt: { lte: limit } },
      data: { status: 'NO_SHOW' },
    });
    return result.count;
  }

  /**
   * RF-AGE-09 / BR-12: atendimento sem hora marcada. Reserva o primeiro box compatível que ficar
   * livre (agora, ou ao fim do último serviço à frente) como agendamento de balcão.
   */
  async function createWalkIn(
    actor: Actor,
    input: { customerId: string; vehicleId: string; serviceIds: string[]; notes?: string },
  ) {
    const config = await settings.get();
    const customer = await prisma.user.findFirst({
      where: { id: input.customerId, role: 'CLIENTE', deletedAt: null, active: true },
      select: { id: true },
    });
    if (!customer) throw new AppError('Cliente não encontrado.', 404, 'NOT_FOUND');

    try {
      return await withRetry(() =>
        prisma.$transaction(
          async (tx) => {
            const booking = await resolveBooking(
              tx,
              input.vehicleId,
              input.serviceIds,
              input.customerId,
              config,
            );
            const current = now();
            const from = new Date(Math.ceil(current.getTime() / 60_000) * 60_000);

            const day = await loadDay(tx, {
              date: toLocalDate(current, config.timezone),
              zone: config.timezone,
              bayType: booking.bayType,
              bufferMinutes: config.bufferMinutes,
              vehicleId: booking.vehicle.id,
            });
            if (!day) {
              throw new AppError('A loja está fechada hoje.', 409, 'STORE_CLOSED');
            }

            const startsAt = earliestStart({
              bays: day.bays,
              from,
              durationMinutes: booking.durationMinutes,
              bufferMinutes: config.bufferMinutes,
              vehicleBusy: day.vehicleBusy,
            });
            if (!startsAt) {
              throw new AppError('Não há capacidade para atender hoje.', 409, 'NO_CAPACITY_TODAY');
            }

            const bay = pickBay(day.bays, startsAt, booking.durationMinutes, config.bufferMinutes);
            if (!bay) throw slotUnavailable();

            const appointment = await tx.appointment.create({
              data: {
                customerId: input.customerId,
                vehicleId: booking.vehicle.id,
                bayId: bay.bayId,
                source: 'COUNTER',
                startsAt,
                endsAt: new Date(startsAt.getTime() + booking.durationMinutes * 60_000),
                durationMinutes: booking.durationMinutes,
                totalInCents: booking.totalInCents,
                status: 'CONFIRMED',
                notes: input.notes,
                createdById: actor.id,
                items: { create: booking.items },
              },
              include: appointmentInclude,
            });
            return { appointment: toStaffDto(appointment), startsAt, immediate: startsAt <= from };
          },
          { isolationLevel: 'Serializable' },
        ),
      );
    } catch (error) {
      if (isOverlapViolation(error)) throw slotUnavailable();
      throw error;
    }
  }

  return {
    createWalkIn,
    getAvailability,
    create,
    createByStaff,
    listMine,
    getMine,
    cancelMine,
    reschedule,
    staffAgenda,
    staffGet,
    staffSetStatus,
    markNoShows,
  };
}

export type SchedulingService = ReturnType<typeof createSchedulingService>;
