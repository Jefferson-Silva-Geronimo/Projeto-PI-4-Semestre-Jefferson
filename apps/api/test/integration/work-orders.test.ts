import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { runSeed } from '../../src/seed/seed.js';
import { buildTestApp } from '../setup/app.js';
import { prisma, resetDatabase } from '../setup/db.js';

// Segunda-feira 2030-06-03 11:00 (America/Sao_Paulo = UTC-3): loja aberta.
const NOW = new Date('2030-06-03T14:00:00Z');
const { app } = buildTestApp({ now: () => NOW });
const PASSWORD = 'senha-segura-123';

type Role = 'ADMIN' | 'ATENDENTE' | 'TECNICO' | 'CLIENTE';

async function createUser(role: Role, email: string) {
  return prisma.user.create({
    data: {
      name: email,
      email,
      role,
      phone: '11999990000',
      passwordHash: await bcrypt.hash(PASSWORD, 4),
    },
  });
}

async function login(email: string) {
  const res = await request(app).post('/v1/auth/login').send({ email, password: PASSWORD });
  return { authorization: `Bearer ${res.body.accessToken as string}` };
}

let plateSeq = 0;
async function createVehicle(userId: string) {
  plateSeq += 1;
  return prisma.vehicle.create({
    data: {
      userId,
      plate: `WOA1${String.fromCharCode(65 + (plateSeq % 26))}${String(plateSeq % 100).padStart(2, '0')}`,
      make: 'Fiat',
      model: 'Argo',
      year: 2022,
      color: 'Preto',
      category: 'HATCH',
    },
  });
}

const serviceByName = (name: string) => prisma.service.findFirstOrThrow({ where: { name } });
const productBySku = (sku: string) => prisma.product.findFirstOrThrow({ where: { sku } });

async function world() {
  await runSeed(prisma, { bcryptCost: 4 });
  const customer = await createUser('CLIENTE', 'cli@x.com');
  const attendant = await createUser('ATENDENTE', 'at@x.com');
  const tech = await createUser('TECNICO', 'tec@x.com');
  const admin = await createUser('ADMIN', 'adm@x.com');
  const vehicle = await createVehicle(customer.id);
  const oil = await serviceByName('Troca de óleo e filtro'); // LIFT, 90 dias de garantia, lembrete
  const bay = await prisma.bay.findFirstOrThrow({ where: { type: 'LIFT' } });
  return {
    customer,
    attendant,
    tech,
    admin,
    vehicle,
    oil,
    bay,
    cli: await login('cli@x.com'),
    at: await login('at@x.com'),
    tec: await login('tec@x.com'),
    adm: await login('adm@x.com'),
  };
}

type World = Awaited<ReturnType<typeof world>>;

async function confirmedAppointment(w: World, startOffsetMin = 0) {
  const start = new Date(NOW.getTime() + startOffsetMin * 60_000);
  return prisma.appointment.create({
    data: {
      customerId: w.customer.id,
      vehicleId: w.vehicle.id,
      bayId: w.bay.id,
      startsAt: start,
      endsAt: new Date(start.getTime() + 60 * 60_000),
      durationMinutes: 60,
      totalInCents: 12000,
      status: 'CONFIRMED',
      items: {
        create: {
          serviceId: w.oil.id,
          serviceName: w.oil.name,
          priceInCents: 12000,
          durationMinutes: 60,
        },
      },
    },
  });
}

async function checkIn(w: World, appointmentId: string, body: object = { odometerKm: 30000 }) {
  return request(app).post(`/v1/staff/appointments/${appointmentId}/check-in`).set(w.at).send(body);
}

describe('ordem de serviço', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('check-in cria a OS com snapshot dos serviços e leva o agendamento a CHECKED_IN', async () => {
    const w = await world();
    const appointment = await confirmedAppointment(w);
    const res = await checkIn(w, appointment.id, {
      odometerKm: 30000,
      fuelLevel: 50,
      belongings: 'Óculos no painel',
      damages: [{ region: 'FRONT_BUMPER', condition: 'SCRATCHED', description: 'Risco leve' }],
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('OPEN');
    expect(res.body.totalInCents).toBe(12000);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ kind: 'SERVICE', warrantyDays: 90 });
    expect(res.body.number).toBeGreaterThan(0);

    const fresh = await prisma.appointment.findUniqueOrThrow({ where: { id: appointment.id } });
    expect(fresh.status).toBe('CHECKED_IN');
    expect(
      (await prisma.vehicle.findUniqueOrThrow({ where: { id: w.vehicle.id } })).odometerKm,
    ).toBe(30000);

    const again = await checkIn(w, appointment.id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_APPOINTMENT_TRANSITION');
  });

  it('cliente e técnico não fazem check-in (RBAC)', async () => {
    const w = await world();
    const appointment = await confirmedAppointment(w);
    const url = `/v1/staff/appointments/${appointment.id}/check-in`;
    expect((await request(app).post(url).set(w.cli).send({})).status).toBe(403);
    expect((await request(app).post(url).set(w.tec).send({})).status).toBe(403);
  });

  it('extra do técnico fica pendente, não soma, e o cliente aprova ou recusa', async () => {
    const w = await world();
    const oil5w30 = await productBySku('OLEO-5W30');
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;
    await request(app)
      .patch(`/v1/staff/work-orders/${wo.id}`)
      .set(w.at)
      .send({ assignedToId: w.tech.id });
    await request(app)
      .patch(`/v1/staff/work-orders/${wo.id}/status`)
      .set(w.tec)
      .send({ action: 'start' });

    const stockBefore = oil5w30.stock;
    const added = await request(app)
      .post(`/v1/staff/work-orders/${wo.id}/items`)
      .set(w.tec)
      .send({ kind: 'PART', productId: oil5w30.id, quantity: 4 });
    expect(added.status).toBe(201);
    expect(added.body.status).toBe('AWAITING_APPROVAL');
    expect(added.body.totalInCents).toBe(12000); // pendente não soma
    const part = added.body.items.find((i: { kind: string }) => i.kind === 'PART');
    expect(part.approvalStatus).toBe('PENDING');
    expect((await productBySku('OLEO-5W30')).stock).toBe(stockBefore - 4); // baixa imediata

    // Aviso na caixa de entrada do cliente, com texto completo.
    const inbox = await request(app).get('/v1/notifications').set(w.cli);
    expect(inbox.body.data[0].body).toMatch(/aprova/i);
    expect(inbox.body.unread).toBe(1);

    // Não pode ficar pronta com pendência.
    const early = await request(app)
      .patch(`/v1/staff/work-orders/${wo.id}/status`)
      .set(w.tec)
      .send({ action: 'ready' });
    expect(early.status).toBe(409);

    const approved = await request(app)
      .post(`/v1/work-orders/${wo.id}/items/${part.id}/approval`)
      .set(w.cli)
      .send({ decision: 'APPROVE' });
    expect(approved.status).toBe(200);
    expect(approved.body.status).toBe('IN_PROGRESS');
    expect(approved.body.totalInCents).toBe(12000 + 4 * 4500);
    const decided = approved.body.items.find((i: { id: string }) => i.id === part.id);
    expect(decided).toMatchObject({ approvalStatus: 'APPROVED', approvalChannel: 'APP' });
    expect(decided.costInCents).toBeUndefined(); // cliente não vê custo

    // Segunda decisão no mesmo item é rejeitada.
    const twice = await request(app)
      .post(`/v1/work-orders/${wo.id}/items/${part.id}/approval`)
      .set(w.cli)
      .send({ decision: 'REJECT' });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('APPROVAL_NOT_PENDING');
  });

  it('recusa devolve a peça ao estoque com ledger', async () => {
    const w = await world();
    const product = await productBySku('FILTRO-OLEO-A');
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;
    const added = await request(app)
      .post(`/v1/staff/work-orders/${wo.id}/items`)
      .set(w.at)
      .send({ kind: 'PART', productId: product.id, quantity: 2, requiresApproval: true });
    const part = added.body.items.find((i: { kind: string }) => i.kind === 'PART');
    expect((await productBySku('FILTRO-OLEO-A')).stock).toBe(product.stock - 2);

    const rejected = await request(app)
      .post(`/v1/work-orders/${wo.id}/items/${part.id}/approval`)
      .set(w.cli)
      .send({ decision: 'REJECT' });
    expect(rejected.body.totalInCents).toBe(12000);
    expect((await productBySku('FILTRO-OLEO-A')).stock).toBe(product.stock);

    const movements = await prisma.stockMovement.findMany({
      where: { productId: product.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(movements.map((m) => m.delta)).toEqual([-2, 2]);
    expect(movements[1]!.balanceAfter).toBe(product.stock);
  });

  it('estoque nunca fica negativo: 20 baixas paralelas de 1 un. com 5 em estoque', async () => {
    const w = await world();
    await prisma.product.updateMany({ where: { sku: 'PANO-MICRO' }, data: { stock: 5 } });
    const product = await productBySku('PANO-MICRO');
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app)
          .post(`/v1/staff/work-orders/${wo.id}/items`)
          .set(w.at)
          .send({ kind: 'PART', productId: product.id, quantity: 1 }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    expect(
      results
        .filter((r) => r.status !== 201)
        .every((r) => r.body.error.code === 'INSUFFICIENT_STOCK'),
    ).toBe(true);
    expect((await productBySku('PANO-MICRO')).stock).toBe(0);
  });

  it('desconto exige motivo, respeita limite do atendente e é auditado', async () => {
    const w = await world();
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;
    const url = `/v1/staff/work-orders/${wo.id}/items`;

    const noReason = await request(app)
      .post(url)
      .set(w.at)
      .send({ kind: 'DISCOUNT', description: 'Desconto', amountInCents: 500 });
    expect(noReason.status).toBe(400);

    const over = await request(app).post(url).set(w.at).send({
      kind: 'DISCOUNT',
      description: 'Desconto',
      amountInCents: 2000, // 12000 * 10% = 1200
      reason: 'Cliente antigo',
    });
    expect(over.status).toBe(403);
    expect(over.body.error.code).toBe('DISCOUNT_LIMIT_EXCEEDED');

    const ok = await request(app).post(url).set(w.at).send({
      kind: 'DISCOUNT',
      description: 'Desconto',
      amountInCents: 1000,
      reason: 'Cliente antigo',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.totalInCents).toBe(11000);
    expect(ok.body.discountInCents).toBe(1000);

    const admin = await request(app).post(url).set(w.adm).send({
      kind: 'DISCOUNT',
      description: 'Desconto gerencial',
      amountInCents: 3000,
      reason: 'Acordo com o cliente',
    });
    expect(admin.status).toBe(201);
    expect(await prisma.auditLog.count({ where: { action: 'WORK_ORDER_DISCOUNT' } })).toBe(2);

    // Técnico não concede desconto.
    await request(app)
      .patch(`/v1/staff/work-orders/${wo.id}`)
      .set(w.at)
      .send({ assignedToId: w.tech.id });
    const tech = await request(app).post(url).set(w.tec).send({
      kind: 'DISCOUNT',
      description: 'Desconto do técnico',
      amountInCents: 100,
      reason: 'sem permissão',
    });
    expect(tech.status).toBe(403);
  });

  it('entrega exige quitação; troco só em dinheiro; gera garantia, lembrete e conclui', async () => {
    const w = await world();
    const appointment = await confirmedAppointment(w);
    const wo = (await checkIn(w, appointment.id, { odometerKm: 30000 })).body;
    const base = `/v1/staff/work-orders/${wo.id}`;
    const action = (a: string, extra: object = {}, who = w.at) =>
      request(app)
        .patch(`${base}/status`)
        .set(who)
        .send({ action: a, ...extra });

    expect((await action('start')).status).toBe(200);
    expect((await action('ready')).status).toBe(200);

    const blocked = await action('deliver');
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('PAYMENT_REQUIRED');
    expect(blocked.body.error.details.balanceInCents).toBe(12000);

    const pay = (body: object) => request(app).post(`${base}/payments`).set(w.at).send(body);
    expect((await pay({ method: 'PIX', amountInCents: 13000 })).status).toBe(400); // acima do saldo
    expect((await pay({ method: 'PIX', amountInCents: 5000, receivedInCents: 6000 })).status).toBe(
      400,
    );

    const partial = await pay({ method: 'PIX', amountInCents: 5000 });
    expect(partial.body.paidInCents).toBe(5000);
    expect((await action('deliver')).status).toBe(409);

    const cash = await pay({ method: 'CASH', amountInCents: 7000, receivedInCents: 10000 });
    expect(cash.body.paidInCents).toBe(12000);
    const cashPayment = await prisma.payment.findFirstOrThrow({ where: { method: 'CASH' } });
    expect(cashPayment.changeInCents).toBe(3000);

    const delivered = await action('deliver');
    expect(delivered.status).toBe(200);
    expect(delivered.body.status).toBe('DELIVERED');
    const warranty = new Date(delivered.body.warrantyUntil).getTime();
    expect(warranty).toBe(NOW.getTime() + 90 * 24 * 60 * 60_000);

    expect(
      (await prisma.appointment.findUniqueOrThrow({ where: { id: appointment.id } })).status,
    ).toBe('COMPLETED');
    const reminder = await prisma.maintenanceReminder.findFirstOrThrow();
    expect(reminder.dueKm).toBe(40000);
    expect(reminder.dueDate!.getTime()).toBe(NOW.getTime() + 180 * 24 * 60 * 60_000);

    // OS entregue não aceita mais itens.
    const late = await request(app)
      .post(`${base}/items`)
      .set(w.at)
      .send({ kind: 'FEE', description: 'Taxa', unitPriceInCents: 100 });
    expect(late.status).toBe(409);
  });

  it('só o admin entrega com saldo devedor, com motivo, e fica auditado', async () => {
    const w = await world();
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;
    const base = `/v1/staff/work-orders/${wo.id}/status`;
    await request(app).patch(base).set(w.at).send({ action: 'start' });
    await request(app).patch(base).set(w.at).send({ action: 'ready' });

    const attendant = await request(app)
      .patch(base)
      .set(w.at)
      .send({ action: 'deliver', allowBalanceDue: true, reason: 'Cliente de confiança' });
    expect(attendant.status).toBe(409);

    const noReason = await request(app)
      .patch(base)
      .set(w.adm)
      .send({ action: 'deliver', allowBalanceDue: true });
    expect(noReason.status).toBe(400);

    const admin = await request(app)
      .patch(base)
      .set(w.adm)
      .send({ action: 'deliver', allowBalanceDue: true, reason: 'Paga na próxima semana' });
    expect(admin.status).toBe(200);
    expect(admin.body.balanceDueReason).toBe('Paga na próxima semana');
    expect(admin.body.balanceInCents).toBe(12000);
    expect(await prisma.auditLog.count({ where: { action: 'DELIVER_WITH_BALANCE' } })).toBe(1);
  });

  it('aprovação por telefone exige observação e fica auditada', async () => {
    const w = await world();
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;
    const fee = await request(app)
      .post(`/v1/staff/work-orders/${wo.id}/items`)
      .set(w.at)
      .send({
        kind: 'FEE',
        description: 'Descarte de óleo',
        unitPriceInCents: 2000,
        requiresApproval: true,
      });
    const item = fee.body.items.find((i: { kind: string }) => i.kind === 'FEE');
    const url = `/v1/staff/work-orders/${wo.id}/items/${item.id}/approve-manually`;

    expect(
      (await request(app).post(url).set(w.at).send({ decision: 'APPROVE', channel: 'PHONE' }))
        .status,
    ).toBe(400);
    const ok = await request(app)
      .post(url)
      .set(w.at)
      .send({ decision: 'APPROVE', channel: 'PHONE', note: 'Cliente autorizou por telefone' });
    expect(ok.status).toBe(200);
    expect(ok.body.totalInCents).toBe(14000);
    expect(ok.body.items.find((i: { id: string }) => i.id === item.id).approvalChannel).toBe(
      'PHONE',
    );
    expect(await prisma.auditLog.count({ where: { action: 'APPROVAL_REGISTERED_MANUALLY' } })).toBe(
      1,
    );
  });

  it('cancelamento devolve peças; com pagamento exige estorno do admin', async () => {
    const w = await world();
    const product = await productBySku('CERA-LIQ');
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;
    const base = `/v1/staff/work-orders/${wo.id}`;
    await request(app)
      .post(`${base}/items`)
      .set(w.at)
      .send({ kind: 'PART', productId: product.id, quantity: 3 });
    expect((await productBySku('CERA-LIQ')).stock).toBe(product.stock - 3);

    const pay = await request(app)
      .post(`${base}/payments`)
      .set(w.at)
      .send({ method: 'PIX', amountInCents: 1000 });
    const paymentId = (await prisma.payment.findFirstOrThrow()).id;
    expect(pay.status).toBe(201);

    const blocked = await request(app)
      .patch(`${base}/status`)
      .set(w.at)
      .send({ action: 'cancel', reason: 'Cliente desistiu' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('WORK_ORDER_HAS_PAYMENTS');

    // Atendente não estorna; admin sim.
    expect(
      (
        await request(app)
          .post(`${base}/payments/${paymentId}/refund`)
          .set(w.at)
          .send({ reason: 'Erro de lançamento' })
      ).status,
    ).toBe(403);
    const refund = await request(app)
      .post(`${base}/payments/${paymentId}/refund`)
      .set(w.adm)
      .send({ reason: 'Erro de lançamento' });
    expect(refund.status).toBe(200);
    expect(refund.body.paidInCents).toBe(0);

    const cancelled = await request(app)
      .patch(`${base}/status`)
      .set(w.at)
      .send({ action: 'cancel', reason: 'Cliente desistiu' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    expect((await productBySku('CERA-LIQ')).stock).toBe(product.stock);
  });

  it('técnico só vê OS atribuídas; cliente A não acessa OS do B', async () => {
    const w = await world();
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;

    expect((await request(app).get(`/v1/staff/work-orders/${wo.id}`).set(w.tec)).status).toBe(404);
    expect((await request(app).get('/v1/staff/work-orders').set(w.tec)).body.data).toHaveLength(0);

    await request(app)
      .patch(`/v1/staff/work-orders/${wo.id}`)
      .set(w.at)
      .send({ assignedToId: w.tech.id });
    expect((await request(app).get(`/v1/staff/work-orders/${wo.id}`).set(w.tec)).status).toBe(200);
    const asTech = await request(app).get(`/v1/staff/work-orders/${wo.id}`).set(w.tec);
    expect(asTech.body.items[0].costInCents).toBeUndefined();

    // Técnico não atribui nem entrega.
    expect(
      (
        await request(app)
          .patch(`/v1/staff/work-orders/${wo.id}`)
          .set(w.tec)
          .send({ assignedToId: null })
      ).status,
    ).toBe(403);

    await createUser('CLIENTE', 'b@x.com');
    const b = await login('b@x.com');
    expect((await request(app).get(`/v1/work-orders/${wo.id}`).set(b)).status).toBe(404);
    expect((await request(app).get('/v1/work-orders').set(b)).body.data).toHaveLength(0);
    expect((await request(app).get('/v1/staff/work-orders').set(w.cli)).status).toBe(403);

    const item = wo.items[0];
    const steal = await request(app)
      .post(`/v1/work-orders/${wo.id}/items/${item.id}/approval`)
      .set(b)
      .send({ decision: 'APPROVE' });
    expect(steal.status).toBe(404);

    // Cliente vê a própria OS sem dados internos.
    const own = await request(app).get(`/v1/work-orders/${wo.id}`).set(w.cli);
    expect(own.status).toBe(200);
    expect(own.body.technician).toBeUndefined();
    expect(own.body.bay).toBeUndefined();
  });

  it('fotos entram por link com legenda obrigatória', async () => {
    const w = await world();
    const wo = (await checkIn(w, (await confirmedAppointment(w)).id)).body;
    const url = `/v1/staff/work-orders/${wo.id}/photos`;

    expect(
      (
        await request(app)
          .post(url)
          .set(w.at)
          .send({ stage: 'CHECK_IN', url: 'https://x.com/a.jpg' })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post(url)
          .set(w.at)
          .send({ stage: 'CHECK_IN', url: 'file:///etc/passwd', caption: 'Frente do carro' })
      ).status,
    ).toBe(400);

    const ok = await request(app)
      .post(url)
      .set(w.at)
      .send({ stage: 'CHECK_IN', url: 'https://x.com/a.jpg', caption: 'Frente do carro' });
    expect(ok.status).toBe(201);
    expect(ok.body.photos).toHaveLength(1);

    const own = await request(app).get(`/v1/work-orders/${wo.id}`).set(w.cli);
    expect(own.body.photos[0].caption).toBe('Frente do carro');
  });

  it('walk-in: atende agora quando há box; senão informa a previsão', async () => {
    const w = await world();
    const alignmentBays = await prisma.bay.findMany({ where: { type: 'ALIGNMENT' } });
    expect(alignmentBays).toHaveLength(1);
    const alignment = await serviceByName('Alinhamento e balanceamento'); // 60 min

    const first = await request(app)
      .post('/v1/staff/walk-ins')
      .set(w.at)
      .send({
        customerId: w.customer.id,
        vehicleId: w.vehicle.id,
        serviceIds: [alignment.id],
        odometerKm: 31000,
      });
    expect(first.status).toBe(201);
    expect(first.body.startsImmediately).toBe(true);
    expect(first.body.workOrder.status).toBe('OPEN');
    expect(first.body.workOrder.appointment.source).toBe('COUNTER');

    const other = await createUser('CLIENTE', 'outro@x.com');
    const otherVehicle = await createVehicle(other.id);
    const second = await request(app)
      .post('/v1/staff/walk-ins')
      .set(w.at)
      .send({
        customerId: other.id,
        vehicleId: otherVehicle.id,
        serviceIds: [alignment.id],
      });
    expect(second.status).toBe(201);
    expect(second.body.startsImmediately).toBe(false);
    // Termina às 12:00 (11:00 + 60 min) + 10 min de buffer.
    expect(new Date(second.body.estimatedStartAt).getTime()).toBeGreaterThanOrEqual(
      NOW.getTime() + 70 * 60_000,
    );

    const queue = await request(app).get('/v1/staff/queue').set(w.at);
    expect(queue.body.data).toHaveLength(2);
  });
});
