import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { runSeed } from '../../src/seed/seed.js';
import { buildTestApp } from '../setup/app.js';
import { prisma, resetDatabase } from '../setup/db.js';

let clock = new Date('2030-06-03T14:00:00Z');
const { app, gateway } = buildTestApp({ now: () => clock });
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

function resetExternalState() {
  gateway.preferences.length = 0;
  gateway.payments.clear();
  gateway.failCreate = false;
  clock = new Date('2030-06-03T14:00:00Z');
}

const product = (sku: string) => prisma.product.findFirstOrThrow({ where: { sku } });

async function addToCart(auth: { authorization: string }, productId: string, quantity: number) {
  return request(app).post('/v1/cart/items').set(auth).send({ productId, quantity });
}

async function world() {
  await runSeed(prisma, { bcryptCost: 4 });
  await createUser('CLIENTE', 'cli@x.com');
  await createUser('ATENDENTE', 'at@x.com');
  await createUser('TECNICO', 'tec@x.com');
  await createUser('ADMIN', 'adm@x.com');
  return {
    cli: await login('cli@x.com'),
    at: await login('at@x.com'),
    tec: await login('tec@x.com'),
    adm: await login('adm@x.com'),
  };
}

type World = Awaited<ReturnType<typeof world>>;

async function checkoutOne(w: World, sku = 'OLEO-5W30', quantity = 2) {
  const p = await product(sku);
  await addToCart(w.cli, p.id, quantity);
  const res = await request(app).post('/v1/payments/checkout').set(w.cli);
  return { res, product: p };
}

function approve(orderId: string, paymentId: string, amountInCents: number, status = 'approved') {
  gateway.payments.set(paymentId, {
    id: paymentId,
    status,
    externalReference: `order-${orderId}`,
    amountInCents,
    methodType: 'bank_transfer',
  });
}

function webhook(paymentId: string, signature = 'valid') {
  return request(app)
    .post(`/v1/payments/webhook?data.id=${paymentId}`)
    .set('x-signature', signature)
    .send({ type: 'payment', data: { id: paymentId } });
}

describe('produtos', () => {
  beforeEach(async () => {
    resetExternalState();
    await resetDatabase();
  });
  afterAll(() => prisma.$disconnect());

  it('catálogo mostra só ativos e filtra "serve no meu carro"', async () => {
    const w = await world();
    const customer = await prisma.user.findFirstOrThrow({ where: { email: 'cli@x.com' } });
    const vehicle = await prisma.vehicle.create({
      data: {
        userId: customer.id,
        plate: 'ABC1D23',
        make: 'Fiat',
        model: 'Argo',
        year: 2022,
        color: 'Preto',
        category: 'HATCH',
      },
    });

    const all = await request(app).get('/v1/products?pageSize=100').set(w.cli);
    const names = all.body.data.map((p: { name: string }) => p.name);
    expect(names).toContain('Filtro de óleo universal');
    expect(all.body.data[0].costInCents).toBeUndefined();
    expect(all.body.data[0].stock).toBeUndefined();

    // Palheta é Chevrolet Onix: não serve no Fiat Argo. Filtro é Fiat: serve.
    const fits = await request(app)
      .get(`/v1/products?pageSize=100&vehicleId=${vehicle.id}`)
      .set(w.cli);
    const fitNames = fits.body.data.map((p: { name: string }) => p.name);
    expect(fitNames).toContain('Filtro de óleo universal');
    expect(fitNames).not.toContain('Palheta limpador 20"');
    expect(fitNames).toContain('Shampoo automotivo 500ml'); // universal

    await prisma.product.updateMany({ where: { sku: 'CERA-LIQ' }, data: { active: false } });
    const afterInactive = await request(app).get('/v1/products?search=cera').set(w.cli);
    expect(afterInactive.body.data).toHaveLength(0);
  });

  it('admin gerencia produtos; atendente só consulta; cliente não acessa', async () => {
    const w = await world();
    const body = {
      sku: 'PNEU-175',
      name: 'Pneu 175/70 R13',
      description: 'Pneu aro 13',
      category: 'PNEUS',
      priceInCents: 35000,
      stock: 8,
      minStock: 2,
      imageUrl: 'https://exemplo.com/pneu.jpg',
    };
    expect((await request(app).post('/v1/admin/products').set(w.at).send(body)).status).toBe(403);
    expect((await request(app).post('/v1/admin/products').set(w.cli).send(body)).status).toBe(403);

    const created = await request(app).post('/v1/admin/products').set(w.adm).send(body);
    expect(created.status).toBe(201);
    expect(created.body.stock).toBe(8);

    const dup = await request(app).post('/v1/admin/products').set(w.adm).send(body);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('SKU_IN_USE');

    expect((await request(app).get('/v1/admin/products').set(w.at)).status).toBe(200);
    expect(
      (await request(app).get('/v1/admin/products?maxStock=10').set(w.adm)).body.data.length,
    ).toBeGreaterThan(0);

    const badUrl = await request(app)
      .patch(`/v1/admin/products/${created.body.id}`)
      .set(w.adm)
      .send({ imageUrl: 'javascript:alert(1)' });
    expect(badUrl.status).toBe(400);

    const movement = await request(app)
      .post(`/v1/admin/products/${created.body.id}/stock`)
      .set(w.adm)
      .send({ reason: 'LOSS', quantity: 3, note: 'Pneus danificados' });
    expect(movement.status).toBe(201);
    expect(movement.body.stock).toBe(5);

    const ledger = await request(app)
      .get(`/v1/admin/products/${created.body.id}/movements`)
      .set(w.adm);
    expect(ledger.body.data.map((m: { delta: number }) => m.delta)).toEqual([-3, 8]);

    const tooMuch = await request(app)
      .post(`/v1/admin/products/${created.body.id}/stock`)
      .set(w.adm)
      .send({ reason: 'LOSS', quantity: 50, note: 'Perda maior que o saldo' });
    expect(tooMuch.status).toBe(409);

    expect(
      (await request(app).delete(`/v1/admin/products/${created.body.id}`).set(w.adm)).status,
    ).toBe(204);
  });

  it('produto vendido não é excluído (PRODUCT_HAS_HISTORY)', async () => {
    const w = await world();
    const { res, product: p } = await checkoutOne(w);
    expect(res.status).toBe(201);
    const del = await request(app).delete(`/v1/admin/products/${p.id}`).set(w.adm);
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('PRODUCT_HAS_HISTORY');
  });
});

describe('carrinho', () => {
  beforeEach(async () => {
    resetExternalState();
    await resetDatabase();
  });

  it('soma quantidades, respeita estoque e limite de 99', async () => {
    const w = await world();
    const p = await product('OLEO-5W30'); // estoque 40
    expect((await addToCart(w.cli, p.id, 10)).status).toBe(201);
    const more = await addToCart(w.cli, p.id, 5);
    expect(more.body.items[0].quantity).toBe(15);
    expect(more.body.totalInCents).toBe(15 * 4500);

    const stock = await addToCart(w.cli, p.id, 30);
    expect(stock.status).toBe(409);
    expect(stock.body.error.code).toBe('INSUFFICIENT_STOCK');

    await prisma.product.update({ where: { id: p.id }, data: { stock: 500 } });
    const limit = await addToCart(w.cli, p.id, 90);
    expect(limit.status).toBe(400);
    expect(limit.body.error.code).toBe('QUANTITY_LIMIT_EXCEEDED');
    expect((await addToCart(w.cli, p.id, 100)).status).toBe(400);
  });

  it('carrinho é por usuário: item de outro cliente não é acessível', async () => {
    const w = await world();
    const p = await product('PANO-MICRO');
    const added = await addToCart(w.cli, p.id, 1);
    const itemId = added.body.items[0].id as string;

    await createUser('CLIENTE', 'b@x.com');
    const b = await login('b@x.com');
    expect((await request(app).get('/v1/cart').set(b)).body.items).toHaveLength(0);
    expect(
      (await request(app).patch(`/v1/cart/items/${itemId}`).set(b).send({ quantity: 3 })).status,
    ).toBe(404);
    expect((await request(app).delete(`/v1/cart/items/${itemId}`).set(b)).status).toBe(404);
    expect((await request(app).get('/v1/cart').set(w.at)).status).toBe(403);
  });
});

describe('checkout e pagamento', () => {
  beforeEach(async () => {
    resetExternalState();
    await resetDatabase();
  });

  it('reserva estoque, calcula o total no servidor e expira em 30 min', async () => {
    const w = await world();
    const { res, product: p } = await checkoutOne(w, 'OLEO-5W30', 2);
    expect(res.status).toBe(201);
    expect(res.body.totalInCents).toBe(9000);
    expect(res.body.initPoint).toContain(res.body.orderId);
    expect(new Date(res.body.expiresAt).getTime()).toBe(clock.getTime() + 30 * 60_000);

    expect((await product('OLEO-5W30')).stock).toBe(p.stock - 2);
    expect((await request(app).get('/v1/cart').set(w.cli)).body.items).toHaveLength(0);
    expect(gateway.preferences[0]?.items[0]).toMatchObject({ quantity: 2, unitPriceInCents: 4500 });

    const order = await request(app).get(`/v1/orders/${res.body.orderId}`).set(w.cli);
    expect(order.body.status).toBe('PENDING_PAYMENT');
    expect(order.body.canRetryPayment).toBe(true);
  });

  it('não existe rota para criar pedido sem pagamento (F2)', async () => {
    const w = await world();
    const res = await request(app).post('/v1/orders').set(w.cli).send({});
    expect(res.status).toBe(404);
  });

  it('carrinho vazio e falha no gateway não deixam reserva presa (F4/cancelReserved)', async () => {
    const w = await world();
    expect((await request(app).post('/v1/payments/checkout').set(w.cli)).body.error.code).toBe(
      'EMPTY_CART',
    );

    const p = await product('OLEO-5W30');
    await addToCart(w.cli, p.id, 3);
    gateway.failCreate = true;
    const failed = await request(app).post('/v1/payments/checkout').set(w.cli);
    expect(failed.status).toBe(502);
    expect(failed.body.error.code).toBe('PAYMENT_GATEWAY_ERROR');

    expect((await product('OLEO-5W30')).stock).toBe(p.stock);
    const order = await prisma.order.findFirstOrThrow();
    expect(order.status).toBe('CANCELLED');
    const payment = await prisma.payment.findFirstOrThrow();
    expect(payment.status).toBe('CANCELLED');
  });

  it('50 checkouts disputando 5 unidades vendem exatamente 5', async () => {
    await runSeed(prisma, { bcryptCost: 4 });
    await prisma.product.updateMany({ where: { sku: 'CERA-LIQ' }, data: { stock: 5 } });
    const p = await product('CERA-LIQ');
    const hash = await bcrypt.hash(PASSWORD, 4);

    const users = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        prisma.user.create({
          data: { name: `c${i}`, email: `c${i}@x.com`, role: 'CLIENTE', passwordHash: hash },
        }),
      ),
    );
    const tokens = await Promise.all(users.map((u) => login(u.email!)));
    await Promise.all(tokens.map((t) => addToCart(t, p.id, 1)));

    const results = await Promise.all(
      tokens.map((t) => request(app).post('/v1/payments/checkout').set(t)),
    );
    const ok = results.filter((r) => r.status === 201);
    expect(ok).toHaveLength(5);
    expect(
      results
        .filter((r) => r.status !== 201)
        .every((r) => r.body.error.code === 'INSUFFICIENT_STOCK'),
    ).toBe(true);
    expect((await product('CERA-LIQ')).stock).toBe(0);
    expect(await prisma.order.count()).toBe(5);
  });

  it('retoma pagamento de pedido pendente e bloqueia após expirar (F4)', async () => {
    const w = await world();
    const { res } = await checkoutOne(w);
    const orderId = res.body.orderId as string;

    const retry = await request(app).post(`/v1/payments/orders/${orderId}/retry`).set(w.cli);
    expect(retry.status).toBe(200);
    expect(gateway.preferences).toHaveLength(2);

    clock = new Date(clock.getTime() + 31 * 60_000);
    const late = await request(app).post(`/v1/payments/orders/${orderId}/retry`).set(w.cli);
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('ORDER_EXPIRED');

    // Outro cliente não retoma pedido alheio.
    await createUser('CLIENTE', 'b@x.com');
    expect(
      (
        await request(app)
          .post(`/v1/payments/orders/${orderId}/retry`)
          .set(await login('b@x.com'))
      ).status,
    ).toBe(404);
  });

  it('job expira pedidos vencidos e devolve a reserva (F3)', async () => {
    const w = await world();
    const { res, product: p } = await checkoutOne(w, 'OLEO-5W30', 4);
    expect((await product('OLEO-5W30')).stock).toBe(p.stock - 4);

    const { createOrdersService } = await import('../../src/modules/store/orders.service.js');
    const { createSettingsService } = await import('../../src/config/settings.js');
    const { createLogger } = await import('../../src/config/logger.js');
    const orders = createOrdersService({
      prisma,
      settings: createSettingsService({ prisma }),
      gateway,
      logger: createLogger({ LOG_LEVEL: 'silent', NODE_ENV: 'test' }),
      now: () => new Date(clock.getTime() + 31 * 60_000),
    });

    expect(await orders.expirePending()).toBe(1);
    expect(await orders.expirePending()).toBe(0); // idempotente
    expect((await product('OLEO-5W30')).stock).toBe(p.stock);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: res.body.orderId } });
    expect(order.status).toBe('EXPIRED');
  });

  it('cliente cancela pedido pendente e a reserva volta', async () => {
    const w = await world();
    const { res, product: p } = await checkoutOne(w, 'PANO-MICRO', 5);
    const cancel = await request(app).patch(`/v1/orders/${res.body.orderId}/cancel`).set(w.cli);
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe('CANCELLED');
    expect((await product('PANO-MICRO')).stock).toBe(p.stock);
    expect(
      (await request(app).patch(`/v1/orders/${res.body.orderId}/cancel`).set(w.cli)).status,
    ).toBe(409);
  });
});

describe('webhook do Mercado Pago', () => {
  beforeEach(async () => {
    resetExternalState();
    await resetDatabase();
  });

  it('rejeita assinatura inválida', async () => {
    await world();
    const res = await webhook('999', 'forged');
    expect(res.status).toBe(401);
  });

  it('aprovado confirma o pedido uma única vez (idempotente)', async () => {
    const w = await world();
    const { res } = await checkoutOne(w);
    const orderId = res.body.orderId as string;
    approve(orderId, 'mp-1', 9000);

    expect((await webhook('mp-1')).status).toBe(200);
    expect((await webhook('mp-1')).status).toBe(200);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.status).toBe('CONFIRMED');
    const payment = await prisma.payment.findFirstOrThrow({ where: { orderId } });
    expect(payment).toMatchObject({ status: 'APPROVED', method: 'PIX', providerPaymentId: 'mp-1' });
    expect(await prisma.notification.count({ where: { type: 'ORDER_CONFIRMED' } })).toBe(1);

    // Notificação "pending" atrasada não rebaixa o pagamento decidido.
    approve(orderId, 'mp-1', 9000, 'pending');
    await webhook('mp-1');
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId } })).status).toBe('APPROVED');
  });

  it('confere o valor em centavos antes de confirmar', async () => {
    const w = await world();
    const { res } = await checkoutOne(w);
    approve(res.body.orderId, 'mp-2', 100); // valor diferente do pedido
    expect((await webhook('mp-2')).status).toBe(200);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: res.body.orderId } });
    expect(order.status).toBe('PENDING_PAYMENT');
    expect(await prisma.auditLog.count({ where: { action: 'PAYMENT_AMOUNT_MISMATCH' } })).toBe(1);
  });

  it('recusado cancela o pedido e devolve o estoque', async () => {
    const w = await world();
    const { res, product: p } = await checkoutOne(w, 'OLEO-5W40', 3);
    approve(res.body.orderId, 'mp-3', 3 * 5200, 'rejected');
    await webhook('mp-3');

    const order = await prisma.order.findUniqueOrThrow({ where: { id: res.body.orderId } });
    expect(order.status).toBe('CANCELLED');
    expect((await product('OLEO-5W40')).stock).toBe(p.stock);
    expect((await prisma.payment.findFirstOrThrow()).status).toBe('REJECTED');
  });

  it('estorno no provedor cancela o pedido e gera alerta, sem devolver estoque sozinho', async () => {
    const w = await world();
    const { res, product: p } = await checkoutOne(w, 'OLEO-5W30', 1);
    approve(res.body.orderId, 'mp-4', 4500);
    await webhook('mp-4');
    approve(res.body.orderId, 'mp-4', 4500, 'refunded');
    await webhook('mp-4');

    const order = await prisma.order.findUniqueOrThrow({ where: { id: res.body.orderId } });
    expect(order.status).toBe('CANCELLED');
    expect((await product('OLEO-5W30')).stock).toBe(p.stock - 1);
    expect(await prisma.auditLog.count({ where: { action: 'PAYMENT_REFUNDED_BY_PROVIDER' } })).toBe(
      1,
    );
  });
});

describe('pedidos na equipe e painel', () => {
  beforeEach(async () => {
    resetExternalState();
    await resetDatabase();
  });

  it('fluxo CONFIRMED → PREPARING → READY → COMPLETED, com RBAC e aviso ao cliente', async () => {
    const w = await world();
    const { res } = await checkoutOne(w);
    const orderId = res.body.orderId as string;
    approve(orderId, 'mp-5', 9000);
    await webhook('mp-5');

    const url = `/v1/staff/orders/${orderId}/status`;
    expect((await request(app).patch(url).set(w.cli).send({ status: 'PREPARING' })).status).toBe(
      403,
    );
    expect((await request(app).patch(url).set(w.tec).send({ status: 'PREPARING' })).status).toBe(
      403,
    );

    // Pulo de etapa é inválido.
    const skip = await request(app).patch(url).set(w.at).send({ status: 'READY_FOR_PICKUP' });
    expect(skip.status).toBe(409);
    expect(skip.body.error.code).toBe('INVALID_ORDER_TRANSITION');

    expect((await request(app).patch(url).set(w.at).send({ status: 'PREPARING' })).status).toBe(
      200,
    );
    const ready = await request(app).patch(url).set(w.at).send({ status: 'READY_FOR_PICKUP' });
    expect(ready.body.status).toBe('READY_FOR_PICKUP');
    expect(
      (await request(app).patch(url).set(w.at).send({ status: 'COMPLETED' })).body.status,
    ).toBe('COMPLETED');

    const inbox = await request(app).get('/v1/notifications').set(w.cli);
    expect(inbox.body.data.map((n: { type: string }) => n.type)).toContain('ORDER_READY');
  });

  it('cancelar pedido pago devolve o estoque e exige motivo', async () => {
    const w = await world();
    const { res, product: p } = await checkoutOne(w, 'ADITIVO-RAD', 2);
    approve(res.body.orderId, 'mp-6', 2 * 2800);
    await webhook('mp-6');
    const url = `/v1/staff/orders/${res.body.orderId}/status`;

    expect((await request(app).patch(url).set(w.at).send({ status: 'CANCELLED' })).status).toBe(
      400,
    );
    const cancelled = await request(app)
      .patch(url)
      .set(w.at)
      .send({ status: 'CANCELLED', reason: 'Cliente desistiu' });
    expect(cancelled.status).toBe(200);
    expect((await product('ADITIVO-RAD')).stock).toBe(p.stock);
  });

  it('painel: cada papel vê o que lhe cabe', async () => {
    const w = await world();
    const { res } = await checkoutOne(w);
    approve(res.body.orderId, 'mp-7', 9000);
    await webhook('mp-7');

    const admin = await request(app).get('/v1/staff/dashboard').set(w.adm);
    expect(admin.status).toBe(200);
    expect(admin.body.ordersAwaiting).toBe(1);
    expect(admin.body.occupancyToday.length).toBeGreaterThan(0);
    expect(admin.body.revenueToday).toBeDefined();

    const attendant = await request(app).get('/v1/staff/dashboard').set(w.at);
    expect(attendant.body.revenueToday).toBeUndefined();
    expect(attendant.body.ordersAwaiting).toBe(1);

    const tech = await request(app).get('/v1/staff/dashboard').set(w.tec);
    expect(tech.body.ordersAwaiting).toBeUndefined();
    expect(tech.body.workOrdersByStatus).toBeDefined();

    expect((await request(app).get('/v1/staff/dashboard').set(w.cli)).status).toBe(403);
  });
});
