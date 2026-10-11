import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { toCsv } from '../../src/modules/reports/reports.service.js';
import { buildTestApp } from '../setup/app.js';
import { prisma, resetDatabase } from '../setup/db.js';

// 2030-06-05 12:00 UTC = 09:00 em São Paulo.
const NOW = new Date('2030-06-05T12:00:00Z');
const { app } = buildTestApp({ now: () => NOW });

async function login(role: 'ADMIN' | 'ATENDENTE', email: string) {
  await prisma.user.create({
    data: {
      name: email,
      email,
      role,
      passwordHash: await bcrypt.hash('senha-segura-123', 4),
    },
  });
  const res = await request(app)
    .post('/v1/auth/login')
    .send({ email, password: 'senha-segura-123' });
  return { authorization: `Bearer ${res.body.accessToken as string}` };
}

describe('toCsv', () => {
  it('usa ponto e vírgula, BOM e escapa aspas e quebras de linha', () => {
    const csv = toCsv({
      name: 't',
      columns: [
        { key: 'a', label: 'Produto' },
        { key: 'b', label: 'Total (R$)' },
      ],
      rows: [{ a: 'Óleo "5W30"; 1L', b: '45,00' }],
    });
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('Produto;Total (R$)');
    expect(csv).toContain('"Óleo ""5W30""; 1L";45,00');
  });
});

describe('relatórios', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  async function seedMoney() {
    const customer = await prisma.user.create({ data: { name: 'C', email: 'c@x.com' } });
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
    const tech = await prisma.user.create({
      data: { name: 'Técnico Um', email: 't@x.com', role: 'TECNICO' },
    });
    const workOrder = await prisma.workOrder.create({
      data: {
        customerId: customer.id,
        vehicleId: vehicle.id,
        assignedToId: tech.id,
        status: 'DELIVERED',
        totalInCents: 15000,
        paidInCents: 15000,
        deliveredAt: new Date('2030-06-04T15:00:00Z'),
      },
    });
    await prisma.payment.create({
      data: {
        workOrderId: workOrder.id,
        provider: 'MANUAL',
        method: 'PIX',
        status: 'APPROVED',
        amountInCents: 15000,
        externalReference: 'manual-1',
        paidAt: new Date('2030-06-04T15:00:00Z'),
      },
    });
    // Fora do período padrão (mais de 30 dias antes).
    await prisma.payment.create({
      data: {
        workOrderId: workOrder.id,
        provider: 'MANUAL',
        method: 'CASH',
        status: 'APPROVED',
        amountInCents: 9999,
        externalReference: 'manual-old',
        paidAt: new Date('2030-03-01T15:00:00Z'),
      },
    });
  }

  it('faturamento por dia e forma de pagamento, respeitando o período', async () => {
    await seedMoney();
    const admin = await login('ADMIN', 'adm@x.com');

    const res = await request(app).get('/v1/admin/reports/revenue').set(admin);
    expect(res.status).toBe(200);
    expect(res.body.rows).toEqual([
      { day: '2030-06-04', origin: 'Ordem de serviço', method: 'PIX', count: 1, total: '150,00' },
    ]);

    const wide = await request(app)
      .get('/v1/admin/reports/revenue?from=2030-01-01&to=2030-06-05')
      .set(admin);
    expect(wide.body.rows).toHaveLength(2);
  });

  it('exporta CSV com cabeçalho de download', async () => {
    await seedMoney();
    const admin = await login('ADMIN', 'adm@x.com');
    const res = await request(app).get('/v1/admin/reports/revenue?format=csv').set(admin);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toContain('faturamento.csv');
    expect(res.text).toContain('Dia;Origem;Forma de pagamento;Pagamentos;Total (R$)');
    expect(res.text).toContain('2030-06-04;Ordem de serviço;PIX;1;150,00');
  });

  it('produtividade por técnico, no-show e produtos', async () => {
    await seedMoney();
    const admin = await login('ADMIN', 'adm@x.com');

    const tech = await request(app).get('/v1/admin/reports/technicians').set(admin);
    expect(tech.body.rows).toEqual([{ technician: 'Técnico Um', orders: 1, total: '150,00' }]);

    const noShow = await request(app).get('/v1/admin/reports/no-show').set(admin);
    expect(noShow.status).toBe(200);
    expect(noShow.body.rows[0]).toMatchObject({ total: 0, rate: '0%' });

    expect((await request(app).get('/v1/admin/reports/products').set(admin)).status).toBe(200);
  });

  it('só administrador acessa; período invertido é rejeitado', async () => {
    const attendant = await login('ATENDENTE', 'at@x.com');
    expect((await request(app).get('/v1/admin/reports/revenue').set(attendant)).status).toBe(403);

    const admin = await login('ADMIN', 'adm@x.com');
    const bad = await request(app)
      .get('/v1/admin/reports/revenue?from=2030-06-10&to=2030-06-01')
      .set(admin);
    expect(bad.status).toBe(400);
  });
});
