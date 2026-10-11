import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { runSeed } from '../../src/seed/seed.js';
import { buildTestApp } from '../setup/app.js';
import { prisma, resetDatabase } from '../setup/db.js';

async function loginAs(
  app: ReturnType<typeof buildTestApp>['app'],
  email: string,
  password: string,
) {
  const res = await request(app).post('/v1/auth/login').send({ email, password });
  return res.body.accessToken as string;
}

async function createUser(role: 'ADMIN' | 'ATENDENTE' | 'TECNICO' | 'CLIENTE', email: string) {
  const bcrypt = (await import('bcryptjs')).default;
  return prisma.user.create({
    data: {
      name: email,
      email,
      role,
      passwordHash: await bcrypt.hash('senha-segura-123', 4),
    },
  });
}

describe('seed', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('é idempotente e cria o admin só com as variáveis informadas', async () => {
    const options = {
      adminEmail: 'dono@autocenter.com',
      adminPassword: 'senha-do-dono-123',
      bcryptCost: 4,
    };
    await runSeed(prisma, options);
    const first = {
      bays: await prisma.bay.count(),
      services: await prisma.service.count(),
      prices: await prisma.servicePrice.count(),
      products: await prisma.product.count(),
      settings: await prisma.setting.count(),
      admins: await prisma.user.count({ where: { role: 'ADMIN' } }),
    };
    await runSeed(prisma, options);
    const second = {
      bays: await prisma.bay.count(),
      services: await prisma.service.count(),
      prices: await prisma.servicePrice.count(),
      products: await prisma.product.count(),
      settings: await prisma.setting.count(),
      admins: await prisma.user.count({ where: { role: 'ADMIN' } }),
    };
    expect(second).toEqual(first);
    expect(first).toMatchObject({ bays: 7, services: 6, admins: 1, settings: 11 });
    // 33 preços: higienização, alinhamento e freios não atendem moto
    expect(first.prices).toBe(6 + 6 + 5 + 6 + 5 + 5);
  });

  it('não cria admin sem credenciais', async () => {
    await runSeed(prisma, { bcryptCost: 4 });
    expect(await prisma.user.count({ where: { role: 'ADMIN' } })).toBe(0);
  });
});

describe('equipe (admin)', () => {
  beforeEach(resetDatabase);

  it('cliente e atendente não acessam /admin/staff (teste negativo)', async () => {
    const { app } = buildTestApp();
    await createUser('CLIENTE', 'cliente@x.com');
    await createUser('ATENDENTE', 'atendente@x.com');
    for (const email of ['cliente@x.com', 'atendente@x.com']) {
      const token = await loginAs(app, email, 'senha-segura-123');
      const res = await request(app).get('/v1/admin/staff').set('authorization', `Bearer ${token}`);
      expect(res.status).toBe(403);
    }
    expect((await request(app).get('/v1/admin/staff')).status).toBe(401);
  });

  it('admin cria, lista e altera membros da equipe com auditoria', async () => {
    const { app } = buildTestApp();
    await createUser('ADMIN', 'admin@x.com');
    const token = await loginAs(app, 'admin@x.com', 'senha-segura-123');
    const auth = { authorization: `Bearer ${token}` };

    const created = await request(app).post('/v1/admin/staff').set(auth).send({
      name: 'Tecnico Novo',
      email: 'tecnico@x.com',
      password: 'senha-do-tecnico-1',
      role: 'TECNICO',
    });
    expect(created.status).toBe(201);
    expect(created.body.passwordHash).toBeUndefined();

    const list = await request(app).get('/v1/admin/staff?role=TECNICO').set(auth);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.pagination.totalItems).toBe(1);

    const techToken = await loginAs(app, 'tecnico@x.com', 'senha-do-tecnico-1');
    const promote = await request(app)
      .patch(`/v1/admin/staff/${created.body.id}`)
      .set(auth)
      .send({ role: 'ATENDENTE' });
    expect(promote.status).toBe(200);
    expect(promote.body.role).toBe('ATENDENTE');

    // Sessão antiga do técnico deixa de valer após a troca de papel (F7).
    const stale = await request(app).get('/v1/auth/me').set('authorization', `Bearer ${techToken}`);
    expect(stale.status).toBe(401);

    const audit = await prisma.auditLog.findMany({ where: { action: 'ROLE_CHANGED' } });
    expect(audit).toHaveLength(1);
  });

  it('não permite rebaixar ou desativar o último admin', async () => {
    const { app } = buildTestApp();
    const admin = await createUser('ADMIN', 'admin@x.com');
    const token = await loginAs(app, 'admin@x.com', 'senha-segura-123');
    const auth = { authorization: `Bearer ${token}` };

    const demote = await request(app)
      .patch(`/v1/admin/staff/${admin.id}`)
      .set(auth)
      .send({ role: 'ATENDENTE' });
    expect(demote.status).toBe(409);
    expect(demote.body.error.code).toBe('LAST_ADMIN');

    const deactivate = await request(app)
      .patch(`/v1/admin/staff/${admin.id}`)
      .set(auth)
      .send({ active: false });
    expect(deactivate.status).toBe(409);
  });

  it('valida entrada: papel CLIENTE e campos extras são rejeitados', async () => {
    const { app } = buildTestApp();
    await createUser('ADMIN', 'admin@x.com');
    const token = await loginAs(app, 'admin@x.com', 'senha-segura-123');
    const res = await request(app)
      .post('/v1/admin/staff')
      .set('authorization', `Bearer ${token}`)
      .send({ name: 'X Y', email: 'x@x.com', password: 'senha-segura-123', role: 'CLIENTE' });
    expect(res.status).toBe(400);
  });
});
