import { randomUUID } from 'node:crypto';
import type {
  AddItemInput,
  AddPhotoInput,
  ApprovalDecisionInput,
  CheckInInput,
  ListWorkOrdersQuery,
  ManualApprovalInput,
  ManualPaymentInput,
  PatchWorkOrderInput,
  WalkInInput,
  WorkOrderActionInput,
} from '@autocenter/contracts';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { SettingsService } from '../../config/settings.js';
import { recordAudit } from '../../shared/audit.js';
import { AppError } from '../../shared/errors/AppError.js';
import { notify } from '../../shared/notify.js';
import { pageArgs, toPaginated } from '../../shared/pagination.js';
import { releaseStock, reserveStock } from '../../shared/stock.js';
import {
  type AppointmentState,
  assertAppointmentTransition,
  assertPaymentTransition,
  assertWorkOrderTransition,
} from '../../shared/state-machines.js';
import type { Actor, SchedulingService } from '../scheduling/scheduling.service.js';

type Tx = Prisma.TransactionClient;

const EDITABLE = ['OPEN', 'AWAITING_APPROVAL', 'IN_PROGRESS'] as const;
const COUNTED_APPROVAL = ['NOT_REQUIRED', 'APPROVED'] as const;

const detailInclude = {
  items: { orderBy: { createdAt: 'asc' } },
  photos: { orderBy: { createdAt: 'asc' } },
  payments: { orderBy: { createdAt: 'asc' } },
  vehicle: { select: { id: true, plate: true, make: true, model: true, color: true } },
  customer: { select: { id: true, name: true, phone: true } },
  technician: { select: { id: true, name: true } },
  bay: { select: { id: true, name: true } },
  appointment: { select: { id: true, status: true, startsAt: true, source: true } },
} satisfies Prisma.WorkOrderInclude;

type WorkOrderDetail = Prisma.WorkOrderGetPayload<{ include: typeof detailInclude }>;

const isManager = (actor: Actor) => actor.role === 'ADMIN';
const isFront = (actor: Actor) => actor.role === 'ADMIN' || actor.role === 'ATENDENTE';

export interface WorkOrdersDeps {
  prisma: PrismaClient;
  settings: SettingsService;
  scheduling: SchedulingService;
  now?: () => Date;
}

export function createWorkOrdersService({
  prisma,
  settings,
  scheduling,
  now = () => new Date(),
}: WorkOrdersDeps) {
  // ---------- apresentação ----------

  /** Visão do cliente: sem custos internos, pagamentos manuais resumidos. */
  function toClientDto(wo: WorkOrderDetail) {
    const { payments, technician: _t, customer: _c, bay: _b, createdById: _by, ...rest } = wo;
    return {
      ...rest,
      items: wo.items.map(({ costInCents: _cost, createdById: _cb, ...item }) => item),
      balanceInCents: Math.max(wo.totalInCents - wo.paidInCents, 0),
      payments: payments
        .filter((p) => p.status === 'APPROVED')
        .map((p) => ({
          id: p.id,
          method: p.method,
          amountInCents: p.amountInCents,
          paidAt: p.paidAt,
        })),
    };
  }

  function toStaffDto(wo: WorkOrderDetail, actor: Actor) {
    const { createdById: _by, ...rest } = wo;
    return {
      ...rest,
      // Custo é informação gerencial: técnico e atendente não veem.
      items: wo.items.map(({ costInCents, ...item }) =>
        isManager(actor) ? { ...item, costInCents } : item,
      ),
      balanceInCents: Math.max(wo.totalInCents - wo.paidInCents, 0),
    };
  }

  // ---------- carregamento e permissão ----------

  async function loadDetail(client: PrismaClient | Tx, id: string): Promise<WorkOrderDetail> {
    const wo = await client.workOrder.findUnique({ where: { id }, include: detailInclude });
    if (!wo) throw new AppError('Ordem de serviço não encontrada.', 404, 'NOT_FOUND');
    return wo;
  }

  /** Técnico só enxerga OS atribuídas a ele (404 para não revelar existência). */
  async function loadForStaff(client: PrismaClient | Tx, id: string, actor: Actor) {
    const wo = await loadDetail(client, id);
    if (actor.role === 'TECNICO' && wo.assignedToId !== actor.id) {
      throw new AppError('Ordem de serviço não encontrada.', 404, 'NOT_FOUND');
    }
    return wo;
  }

  function assertEditable(status: string) {
    if (!(EDITABLE as readonly string[]).includes(status)) {
      throw new AppError(
        'A ordem de serviço não pode mais ser alterada.',
        409,
        'WORK_ORDER_NOT_EDITABLE',
      );
    }
  }

  // ---------- totais (desnormalizados, recalculados na mesma transação) ----------

  async function recalc(tx: Tx, workOrderId: string): Promise<void> {
    const [items, payments] = await Promise.all([
      tx.workOrderItem.findMany({ where: { workOrderId } }),
      tx.payment.findMany({ where: { workOrderId, status: 'APPROVED' } }),
    ]);
    const counted = items.filter((item) =>
      (COUNTED_APPROVAL as readonly string[]).includes(item.approvalStatus),
    );
    const subtotal = counted
      .filter((item) => item.kind !== 'DISCOUNT')
      .reduce((sum, item) => sum + item.subtotalInCents, 0);
    const discount = counted
      .filter((item) => item.kind === 'DISCOUNT')
      .reduce((sum, item) => sum + Math.abs(item.subtotalInCents), 0);
    const paid = payments.reduce((sum, p) => sum + p.amountInCents, 0);

    await tx.workOrder.update({
      where: { id: workOrderId },
      data: {
        subtotalInCents: subtotal,
        discountInCents: discount,
        totalInCents: Math.max(subtotal - discount, 0),
        paidInCents: paid,
      },
    });
  }

  /** Mantém o agendamento coerente com a OS (BR-11). */
  async function syncAppointment(
    tx: Tx,
    appointmentId: string | null,
    target: AppointmentState,
  ): Promise<void> {
    if (!appointmentId) return;
    const appointment = await tx.appointment.findUnique({ where: { id: appointmentId } });
    if (!appointment || appointment.status === target) return;

    const path: AppointmentState[] =
      target === 'COMPLETED' && appointment.status === 'CHECKED_IN'
        ? ['IN_PROGRESS', 'COMPLETED']
        : [target];
    let current = appointment.status as AppointmentState;
    for (const step of path) {
      assertAppointmentTransition(current, step);
      current = step;
    }
    await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: current,
        ...(current === 'CANCELLED' ? { cancelledAt: now() } : {}),
      },
    });
  }

  async function bumpOdometer(tx: Tx, vehicleId: string, odometerKm?: number | null) {
    if (odometerKm === undefined || odometerKm === null) return;
    await tx.vehicle.updateMany({
      where: { id: vehicleId, OR: [{ odometerKm: null }, { odometerKm: { lt: odometerKm } }] },
      data: { odometerKm },
    });
  }

  // ---------- check-in e walk-in ----------

  async function checkInAppointment(actor: Actor, appointmentId: string, input: CheckInInput) {
    return prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findUnique({
        where: { id: appointmentId },
        include: { items: true },
      });
      if (!appointment) throw new AppError('Agendamento não encontrado.', 404, 'NOT_FOUND');
      assertAppointmentTransition(appointment.status, 'CHECKED_IN');

      const services = await tx.service.findMany({
        where: { id: { in: appointment.items.map((i) => i.serviceId) } },
        select: { id: true, warrantyDays: true },
      });
      const warranty = new Map(services.map((s) => [s.id, s.warrantyDays]));

      const workOrder = await tx.workOrder.create({
        data: {
          customerId: appointment.customerId,
          vehicleId: appointment.vehicleId,
          appointmentId: appointment.id,
          bayId: appointment.bayId,
          odometerKm: input.odometerKm,
          fuelLevel: input.fuelLevel,
          belongings: input.belongings,
          checkInNotes: input.checkInNotes,
          damages: input.damages as Prisma.InputJsonValue | undefined,
          createdById: actor.id,
          items: {
            create: appointment.items.map((item) => ({
              kind: 'SERVICE' as const,
              serviceId: item.serviceId,
              description: item.serviceName,
              quantity: 1,
              unitPriceInCents: item.priceInCents,
              subtotalInCents: item.priceInCents,
              warrantyDays: warranty.get(item.serviceId) || null,
              createdById: actor.id,
            })),
          },
        },
      });
      await tx.appointment.update({
        where: { id: appointment.id },
        data: { status: 'CHECKED_IN' },
      });
      await bumpOdometer(tx, appointment.vehicleId, input.odometerKm);
      await recalc(tx, workOrder.id);
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'WORK_ORDER_CHECK_IN',
        entityType: 'WorkOrder',
        entityId: workOrder.id,
        after: { appointmentId },
      });
      return toStaffDto(await loadDetail(tx, workOrder.id), actor);
    });
  }

  async function walkIn(actor: Actor, input: WalkInInput) {
    const { customerId, vehicleId, serviceIds, notes, ...checkIn } = input;
    const booked = await scheduling.createWalkIn(actor, {
      customerId,
      vehicleId,
      serviceIds,
      notes,
    });
    const workOrder = await checkInAppointment(actor, booked.appointment.id, checkIn);
    return {
      workOrder,
      estimatedStartAt: booked.startsAt,
      startsImmediately: booked.immediate,
    };
  }

  // ---------- consultas ----------

  async function listMine(customerId: string, query: ListWorkOrdersQuery) {
    const where: Prisma.WorkOrderWhereInput = {
      customerId,
      ...(query.status ? { status: query.status } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.workOrder.findMany({
        where,
        include: detailInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.workOrder.count({ where }),
    ]);
    return toPaginated(rows.map(toClientDto), total, query);
  }

  async function getMine(customerId: string, id: string) {
    const wo = await prisma.workOrder.findFirst({
      where: { id, customerId },
      include: detailInclude,
    });
    if (!wo) throw new AppError('Ordem de serviço não encontrada.', 404, 'NOT_FOUND');
    return toClientDto(wo);
  }

  async function listStaff(actor: Actor, query: ListWorkOrdersQuery) {
    const where: Prisma.WorkOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      // Técnico: sempre apenas as suas, ignorando o filtro enviado.
      ...(actor.role === 'TECNICO'
        ? { assignedToId: actor.id }
        : query.assignedToId
          ? { assignedToId: query.assignedToId }
          : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.workOrder.findMany({
        where,
        include: detailInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      prisma.workOrder.count({ where }),
    ]);
    return toPaginated(
      rows.map((row) => toStaffDto(row, actor)),
      total,
      query,
    );
  }

  async function getStaff(actor: Actor, id: string) {
    return toStaffDto(await loadForStaff(prisma, id, actor), actor);
  }

  /** Fila do dia: OS ativas e previsão de início dos atendimentos de balcão. */
  async function queue(actor: Actor) {
    const rows = await prisma.workOrder.findMany({
      where: { status: { in: ['OPEN', 'AWAITING_APPROVAL', 'IN_PROGRESS', 'READY'] } },
      include: detailInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return {
      data: rows.map((row) => ({
        ...toStaffDto(row, actor),
        estimatedStartAt: row.appointment?.startsAt ?? null,
      })),
    };
  }

  // ---------- edição ----------

  async function patch(actor: Actor, id: string, input: PatchWorkOrderInput) {
    return prisma.$transaction(async (tx) => {
      const wo = await loadForStaff(tx, id, actor);
      assertEditable(wo.status);

      if ((input.assignedToId !== undefined || input.bayId !== undefined) && !isFront(actor)) {
        throw new AppError('Você não tem permissão para esta ação.', 403, 'FORBIDDEN');
      }
      if (input.assignedToId) {
        const tech = await tx.user.findFirst({
          where: { id: input.assignedToId, role: 'TECNICO', active: true, deletedAt: null },
        });
        if (!tech) throw new AppError('Técnico não encontrado.', 404, 'NOT_FOUND');
      }
      if (input.bayId) {
        const bay = await tx.bay.findFirst({ where: { id: input.bayId, active: true } });
        if (!bay) throw new AppError('Box não encontrado.', 404, 'NOT_FOUND');
      }

      await tx.workOrder.update({
        where: { id },
        data: {
          odometerKm: input.odometerKm,
          fuelLevel: input.fuelLevel,
          belongings: input.belongings,
          checkInNotes: input.checkInNotes,
          damages: input.damages as Prisma.InputJsonValue | undefined,
          assignedToId: input.assignedToId,
          bayId: input.bayId,
        },
      });
      await bumpOdometer(tx, wo.vehicleId, input.odometerKm);
      return toStaffDto(await loadDetail(tx, id), actor);
    });
  }

  // ---------- itens ----------

  async function addItem(actor: Actor, id: string, input: AddItemInput, ip?: string) {
    const config = await settings.get();
    return prisma.$transaction(async (tx) => {
      const wo = await loadForStaff(tx, id, actor);
      assertEditable(wo.status);
      const isTech = actor.role === 'TECNICO';

      let data: Prisma.WorkOrderItemUncheckedCreateInput;
      let needsApproval = false;

      if (input.kind === 'DISCOUNT') {
        if (isTech) throw new AppError('Você não tem permissão para esta ação.', 403, 'FORBIDDEN');
        const counted = wo.items.filter((item) =>
          (COUNTED_APPROVAL as readonly string[]).includes(item.approvalStatus),
        );
        const base = counted
          .filter((item) => item.kind !== 'DISCOUNT')
          .reduce((sum, item) => sum + item.subtotalInCents, 0);
        const already = counted
          .filter((item) => item.kind === 'DISCOUNT')
          .reduce((sum, item) => sum + Math.abs(item.subtotalInCents), 0);
        const requested = already + input.amountInCents;

        if (requested > base) {
          throw new AppError(
            'O desconto não pode ser maior que o total da ordem de serviço.',
            400,
            'DISCOUNT_EXCEEDS_TOTAL',
          );
        }
        if (!isManager(actor)) {
          const limit = Math.floor((base * config.maxDiscountPercentAttendant) / 100);
          if (requested > limit) {
            throw new AppError(
              'Desconto acima do limite permitido para o seu perfil.',
              403,
              'DISCOUNT_LIMIT_EXCEEDED',
              { limitInCents: limit, maxPercent: config.maxDiscountPercentAttendant },
            );
          }
        }
        data = {
          workOrderId: id,
          kind: 'DISCOUNT',
          description: input.description,
          quantity: 1,
          unitPriceInCents: input.amountInCents,
          subtotalInCents: -input.amountInCents,
          reason: input.reason,
          createdById: actor.id,
        };
      } else if (input.kind === 'SERVICE') {
        needsApproval = input.requiresApproval || isTech;
        const service = await tx.service.findFirst({
          where: { id: input.serviceId, active: true },
        });
        if (!service) throw new AppError('Serviço não encontrado.', 404, 'NOT_FOUND');
        const vehicle = await tx.vehicle.findUniqueOrThrow({ where: { id: wo.vehicleId } });
        const price = await tx.servicePrice.findUnique({
          where: {
            serviceId_vehicleCategory: { serviceId: service.id, vehicleCategory: vehicle.category },
          },
        });
        if (!price) {
          throw new AppError(
            'O serviço não está disponível para esta categoria de veículo.',
            422,
            'SERVICE_NOT_AVAILABLE_FOR_VEHICLE',
          );
        }
        data = {
          workOrderId: id,
          kind: 'SERVICE',
          serviceId: service.id,
          description: service.name,
          quantity: 1,
          unitPriceInCents: price.priceInCents,
          subtotalInCents: price.priceInCents,
          warrantyDays: service.warrantyDays || null,
          createdById: actor.id,
        };
      } else if (input.kind === 'PART') {
        needsApproval = input.requiresApproval || isTech;
        const product = await tx.product.findFirst({
          where: { id: input.productId, active: true },
        });
        if (!product) throw new AppError('Produto não encontrado.', 404, 'NOT_FOUND');
        // BR-14: baixa imediata, mesmo pendente de aprovação; recusa/remoção estorna.
        await reserveStock(tx, {
          productId: product.id,
          quantity: input.quantity,
          reason: 'WORK_ORDER_USE',
          refType: 'WORK_ORDER',
          refId: id,
          actorId: actor.id,
        });
        data = {
          workOrderId: id,
          kind: 'PART',
          productId: product.id,
          description: product.name,
          quantity: input.quantity,
          unitPriceInCents: product.priceInCents,
          subtotalInCents: product.priceInCents * input.quantity,
          costInCents: product.costInCents,
          createdById: actor.id,
        };
      } else {
        needsApproval = input.requiresApproval || isTech;
        data = {
          workOrderId: id,
          kind: 'FEE',
          description: input.description,
          quantity: input.quantity,
          unitPriceInCents: input.unitPriceInCents,
          subtotalInCents: input.unitPriceInCents * input.quantity,
          createdById: actor.id,
        };
      }

      if (needsApproval) {
        data.approvalStatus = 'PENDING';
        data.approvalRequestedAt = now();
      }
      const item = await tx.workOrderItem.create({ data });

      if (needsApproval && wo.status !== 'AWAITING_APPROVAL') {
        assertWorkOrderTransition(wo.status, 'AWAITING_APPROVAL');
        await tx.workOrder.update({ where: { id }, data: { status: 'AWAITING_APPROVAL' } });
      }
      if (needsApproval) {
        await notify(tx, {
          userId: wo.customerId,
          type: 'APPROVAL_REQUESTED',
          title: 'Aprovação pendente',
          body: `Precisamos da sua aprovação: ${item.description}, ${(item.subtotalInCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`,
          data: { workOrderId: id, itemId: item.id },
        });
      }
      if (input.kind === 'DISCOUNT') {
        await recordAudit(tx, {
          actorId: actor.id,
          action: 'WORK_ORDER_DISCOUNT',
          entityType: 'WorkOrder',
          entityId: id,
          after: { itemId: item.id, amountInCents: input.amountInCents },
          reason: input.reason,
          ip,
        });
      }

      await recalc(tx, id);
      return toStaffDto(await loadDetail(tx, id), actor);
    });
  }

  /** Quando não resta item pendente, a OS volta a andamento (BR-13). */
  async function resumeIfResolved(tx: Tx, workOrderId: string): Promise<void> {
    const wo = await tx.workOrder.findUniqueOrThrow({ where: { id: workOrderId } });
    if (wo.status !== 'AWAITING_APPROVAL') return;
    const pending = await tx.workOrderItem.count({
      where: { workOrderId, approvalStatus: 'PENDING' },
    });
    if (pending > 0) return;
    assertWorkOrderTransition(wo.status, 'IN_PROGRESS');
    await tx.workOrder.update({
      where: { id: workOrderId },
      data: { status: 'IN_PROGRESS', startedAt: wo.startedAt ?? now() },
    });
    await syncAppointment(tx, wo.appointmentId, 'IN_PROGRESS');
  }

  async function removeItem(actor: Actor, id: string, itemId: string, ip?: string) {
    return prisma.$transaction(async (tx) => {
      const wo = await loadForStaff(tx, id, actor);
      assertEditable(wo.status);
      const item = wo.items.find((i) => i.id === itemId);
      if (!item) throw new AppError('Item não encontrado.', 404, 'NOT_FOUND');
      if (actor.role === 'TECNICO' && item.createdById !== actor.id) {
        throw new AppError('Você não tem permissão para esta ação.', 403, 'FORBIDDEN');
      }

      await tx.workOrderItem.delete({ where: { id: itemId } });
      // Recusado já devolveu o estoque; demais peças devolvem agora.
      if (item.kind === 'PART' && item.productId && item.approvalStatus !== 'REJECTED') {
        await releaseStock(tx, {
          productId: item.productId,
          quantity: item.quantity,
          reason: 'WORK_ORDER_RETURN',
          refType: 'WORK_ORDER',
          refId: id,
          actorId: actor.id,
        });
      }
      if (item.kind === 'DISCOUNT') {
        await recordAudit(tx, {
          actorId: actor.id,
          action: 'WORK_ORDER_DISCOUNT_REMOVED',
          entityType: 'WorkOrder',
          entityId: id,
          before: { itemId, amountInCents: Math.abs(item.subtotalInCents) },
          ip,
        });
      }
      await recalc(tx, id);
      await resumeIfResolved(tx, id);
      return toStaffDto(await loadDetail(tx, id), actor);
    });
  }

  // ---------- aprovação de extras ----------

  async function decide(
    tx: Tx,
    params: {
      workOrderId: string;
      itemId: string;
      decision: 'APPROVE' | 'REJECT';
      channel: 'APP' | 'PHONE' | 'COUNTER';
      deciderId: string;
      note?: string;
    },
  ) {
    const item = await tx.workOrderItem.findFirst({
      where: { id: params.itemId, workOrderId: params.workOrderId },
    });
    if (!item) throw new AppError('Item não encontrado.', 404, 'NOT_FOUND');
    if (item.approvalStatus !== 'PENDING') {
      throw new AppError('Este item não está aguardando aprovação.', 409, 'APPROVAL_NOT_PENDING');
    }
    const approved = params.decision === 'APPROVE';
    await tx.workOrderItem.update({
      where: { id: item.id },
      data: {
        approvalStatus: approved ? 'APPROVED' : 'REJECTED',
        approvalChannel: params.channel,
        approvalDecidedAt: now(),
        approvalDecidedById: params.deciderId,
        approvalNote: params.note,
      },
    });
    if (!approved && item.kind === 'PART' && item.productId) {
      await releaseStock(tx, {
        productId: item.productId,
        quantity: item.quantity,
        reason: 'WORK_ORDER_RETURN',
        refType: 'WORK_ORDER',
        refId: params.workOrderId,
        actorId: params.deciderId,
      });
    }
    await recalc(tx, params.workOrderId);
    await resumeIfResolved(tx, params.workOrderId);
  }

  async function approveByCustomer(
    customerId: string,
    workOrderId: string,
    itemId: string,
    input: ApprovalDecisionInput,
  ) {
    return prisma.$transaction(async (tx) => {
      const wo = await tx.workOrder.findFirst({ where: { id: workOrderId, customerId } });
      if (!wo) throw new AppError('Ordem de serviço não encontrada.', 404, 'NOT_FOUND');
      await decide(tx, {
        workOrderId,
        itemId,
        decision: input.decision,
        channel: 'APP',
        deciderId: customerId,
      });
      const detail = await loadDetail(tx, workOrderId);
      return toClientDto(detail);
    });
  }

  async function approveManually(
    actor: Actor,
    workOrderId: string,
    itemId: string,
    input: ManualApprovalInput,
    ip?: string,
  ) {
    return prisma.$transaction(async (tx) => {
      await loadForStaff(tx, workOrderId, actor);
      await decide(tx, {
        workOrderId,
        itemId,
        decision: input.decision,
        channel: input.channel,
        deciderId: actor.id,
        note: input.note,
      });
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'APPROVAL_REGISTERED_MANUALLY',
        entityType: 'WorkOrderItem',
        entityId: itemId,
        after: { decision: input.decision, channel: input.channel },
        reason: input.note,
        ip,
      });
      return toStaffDto(await loadDetail(tx, workOrderId), actor);
    });
  }

  async function resendApproval(actor: Actor, workOrderId: string, itemId: string) {
    return prisma.$transaction(async (tx) => {
      const wo = await loadForStaff(tx, workOrderId, actor);
      const item = wo.items.find((i) => i.id === itemId);
      if (!item) throw new AppError('Item não encontrado.', 404, 'NOT_FOUND');
      if (item.approvalStatus !== 'PENDING') {
        throw new AppError('Este item não está aguardando aprovação.', 409, 'APPROVAL_NOT_PENDING');
      }
      await tx.workOrderItem.update({
        where: { id: itemId },
        data: { approvalRequestedAt: now() },
      });
      await notify(tx, {
        userId: wo.customerId,
        type: 'APPROVAL_REQUESTED',
        title: 'Aprovação pendente',
        body: `Lembrete: precisamos da sua aprovação para ${item.description}.`,
        data: { workOrderId, itemId },
      });
      return toStaffDto(await loadDetail(tx, workOrderId), actor);
    });
  }

  // ---------- fotos (por link) ----------

  async function addPhoto(actor: Actor, id: string, input: AddPhotoInput) {
    return prisma.$transaction(async (tx) => {
      await loadForStaff(tx, id, actor);
      await tx.workOrderPhoto.create({
        data: {
          workOrderId: id,
          stage: input.stage,
          url: input.url,
          caption: input.caption,
          takenById: actor.id,
        },
      });
      return toStaffDto(await loadDetail(tx, id), actor);
    });
  }

  async function removePhoto(actor: Actor, id: string, photoId: string) {
    return prisma.$transaction(async (tx) => {
      await loadForStaff(tx, id, actor);
      const result = await tx.workOrderPhoto.deleteMany({
        where: { id: photoId, workOrderId: id },
      });
      if (result.count !== 1) throw new AppError('Foto não encontrada.', 404, 'NOT_FOUND');
      return toStaffDto(await loadDetail(tx, id), actor);
    });
  }

  // ---------- pagamentos manuais ----------

  async function addPayment(actor: Actor, id: string, input: ManualPaymentInput) {
    return prisma.$transaction(async (tx) => {
      const wo = await loadDetail(tx, id);
      if (wo.status === 'CANCELLED') {
        throw new AppError('A ordem de serviço está cancelada.', 409, 'WORK_ORDER_NOT_EDITABLE');
      }
      const balance = wo.totalInCents - wo.paidInCents;
      if (input.amountInCents > balance) {
        throw new AppError(
          'O valor é maior que o saldo da ordem de serviço.',
          400,
          'AMOUNT_EXCEEDS_BALANCE',
          { balanceInCents: Math.max(balance, 0) },
        );
      }
      const change =
        input.method === 'CASH' && input.receivedInCents
          ? input.receivedInCents - input.amountInCents
          : 0;

      await tx.payment.create({
        data: {
          workOrderId: id,
          provider: 'MANUAL',
          method: input.method,
          status: 'APPROVED',
          amountInCents: input.amountInCents,
          changeInCents: change,
          externalReference: `manual-${randomUUID()}`,
          receivedById: actor.id,
          paidAt: now(),
          note: input.note,
        },
      });
      await recalc(tx, id);
      return toStaffDto(await loadDetail(tx, id), actor);
    });
  }

  async function refundPayment(
    actor: Actor,
    workOrderId: string,
    paymentId: string,
    reason: string,
    ip?: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({ where: { id: paymentId, workOrderId } });
      if (!payment) throw new AppError('Pagamento não encontrado.', 404, 'NOT_FOUND');
      assertPaymentTransition(payment.status, 'REFUNDED');
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'REFUNDED', note: reason },
      });
      await recalc(tx, workOrderId);
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'PAYMENT_REFUNDED',
        entityType: 'Payment',
        entityId: paymentId,
        before: { status: payment.status, amountInCents: payment.amountInCents },
        after: { status: 'REFUNDED' },
        reason,
        ip,
      });
      return toStaffDto(await loadDetail(tx, workOrderId), actor);
    });
  }

  // ---------- ações de estado ----------

  async function applyAction(actor: Actor, id: string, input: WorkOrderActionInput, ip?: string) {
    return prisma.$transaction(async (tx) => {
      const wo = await loadForStaff(tx, id, actor);

      switch (input.action) {
        case 'start': {
          assertWorkOrderTransition(wo.status, 'IN_PROGRESS');
          await tx.workOrder.update({
            where: { id },
            data: { status: 'IN_PROGRESS', startedAt: wo.startedAt ?? now() },
          });
          await syncAppointment(tx, wo.appointmentId, 'IN_PROGRESS');
          break;
        }

        case 'ready': {
          assertWorkOrderTransition(wo.status, 'READY');
          const pending = await tx.workOrderItem.count({
            where: { workOrderId: id, approvalStatus: 'PENDING' },
          });
          if (pending > 0) {
            throw new AppError(
              'Existem itens aguardando aprovação do cliente.',
              409,
              'PENDING_APPROVALS',
              { pending },
            );
          }
          await tx.workOrder.update({ where: { id }, data: { status: 'READY', readyAt: now() } });
          await notify(tx, {
            userId: wo.customerId,
            type: 'WORK_ORDER_READY',
            title: 'Seu veículo está pronto',
            body: `O ${wo.vehicle.make} ${wo.vehicle.model} de placa ${wo.vehicle.plate.split('').join(' ')} está pronto para retirada.`,
            data: { workOrderId: id },
          });
          break;
        }

        case 'rework': {
          if (!isFront(actor)) {
            throw new AppError('Você não tem permissão para esta ação.', 403, 'FORBIDDEN');
          }
          assertWorkOrderTransition(wo.status, 'IN_PROGRESS');
          await tx.workOrder.update({
            where: { id },
            data: { status: 'IN_PROGRESS', readyAt: null },
          });
          await recordAudit(tx, {
            actorId: actor.id,
            action: 'WORK_ORDER_REWORK',
            entityType: 'WorkOrder',
            entityId: id,
            reason: input.reason,
            ip,
          });
          break;
        }

        case 'deliver': {
          if (!isFront(actor)) {
            throw new AppError('Você não tem permissão para esta ação.', 403, 'FORBIDDEN');
          }
          assertWorkOrderTransition(wo.status, 'DELIVERED');
          const balance = wo.totalInCents - wo.paidInCents;
          let balanceDueReason: string | undefined;

          if (balance > 0) {
            if (!(isManager(actor) && input.allowBalanceDue)) {
              throw new AppError(
                'Receba o pagamento antes de entregar o veículo.',
                409,
                'PAYMENT_REQUIRED',
                { balanceInCents: balance },
              );
            }
            balanceDueReason = input.reason;
            await recordAudit(tx, {
              actorId: actor.id,
              action: 'DELIVER_WITH_BALANCE',
              entityType: 'WorkOrder',
              entityId: id,
              after: { balanceInCents: balance },
              reason: input.reason,
              ip,
            });
          }

          const deliveredAt = now();
          const counted = wo.items.filter((item) =>
            (COUNTED_APPROVAL as readonly string[]).includes(item.approvalStatus),
          );
          // BR-17: garantia = entrega + maior prazo entre serviços e peças.
          const maxWarranty = Math.max(
            0,
            ...counted
              .filter((item) => item.kind === 'SERVICE' || item.kind === 'PART')
              .map((item) => item.warrantyDays ?? 0),
          );
          const warrantyUntil =
            maxWarranty > 0
              ? new Date(deliveredAt.getTime() + maxWarranty * 24 * 60 * 60_000)
              : null;

          await tx.workOrder.update({
            where: { id },
            data: { status: 'DELIVERED', deliveredAt, warrantyUntil, balanceDueReason },
          });

          // BR-18: lembretes de manutenção por data e/ou km.
          const serviceIds = counted.flatMap((i) =>
            i.kind === 'SERVICE' && i.serviceId ? [i.serviceId] : [],
          );
          const services = await tx.service.findMany({
            where: { id: { in: serviceIds } },
            select: { id: true, reminderDays: true, reminderKm: true },
          });
          for (const service of services) {
            if (!service.reminderDays && !service.reminderKm) continue;
            const item = counted.find((i) => i.serviceId === service.id)!;
            await tx.maintenanceReminder.create({
              data: {
                userId: wo.customerId,
                vehicleId: wo.vehicleId,
                workOrderId: id,
                title: item.description,
                dueDate: service.reminderDays
                  ? new Date(deliveredAt.getTime() + service.reminderDays * 24 * 60 * 60_000)
                  : null,
                dueKm:
                  service.reminderKm && wo.odometerKm !== null
                    ? wo.odometerKm + service.reminderKm
                    : null,
              },
            });
          }

          await syncAppointment(tx, wo.appointmentId, 'COMPLETED');
          await notify(tx, {
            userId: wo.customerId,
            type: 'WORK_ORDER_DELIVERED',
            title: 'Veículo entregue',
            body: warrantyUntil
              ? `Obrigado! Sua garantia vale até ${warrantyUntil.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`
              : 'Obrigado pela preferência!',
            data: { workOrderId: id },
          });
          break;
        }

        case 'cancel': {
          if (!isFront(actor)) {
            throw new AppError('Você não tem permissão para esta ação.', 403, 'FORBIDDEN');
          }
          assertWorkOrderTransition(wo.status, 'CANCELLED');
          if (wo.paidInCents > 0) {
            throw new AppError(
              'Estorne os pagamentos antes de cancelar a ordem de serviço.',
              409,
              'WORK_ORDER_HAS_PAYMENTS',
            );
          }
          // Peças já baixadas voltam ao estoque (recusadas já voltaram).
          for (const item of wo.items) {
            if (item.kind === 'PART' && item.productId && item.approvalStatus !== 'REJECTED') {
              await releaseStock(tx, {
                productId: item.productId,
                quantity: item.quantity,
                reason: 'WORK_ORDER_RETURN',
                refType: 'WORK_ORDER',
                refId: id,
                actorId: actor.id,
              });
            }
          }
          await tx.workOrder.update({
            where: { id },
            data: { status: 'CANCELLED', cancelReason: input.reason },
          });
          await syncAppointment(tx, wo.appointmentId, 'CANCELLED');
          await recordAudit(tx, {
            actorId: actor.id,
            action: 'WORK_ORDER_CANCELLED',
            entityType: 'WorkOrder',
            entityId: id,
            reason: input.reason,
            ip,
          });
          break;
        }
      }

      await recalc(tx, id);
      return toStaffDto(await loadDetail(tx, id), actor);
    });
  }

  return {
    checkInAppointment,
    walkIn,
    listMine,
    getMine,
    listStaff,
    getStaff,
    queue,
    patch,
    addItem,
    removeItem,
    approveByCustomer,
    approveManually,
    resendApproval,
    addPhoto,
    removePhoto,
    addPayment,
    refundPayment,
    applyAction,
  };
}

export type WorkOrdersService = ReturnType<typeof createWorkOrdersService>;
