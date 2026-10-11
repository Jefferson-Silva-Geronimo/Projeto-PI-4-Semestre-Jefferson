import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../setup/app.js';
import { prisma, resetDatabase } from '../setup/db.js';

const { app } = buildTestApp();
const PASSWORD = 'senha-segura-123';

async function createUser(
  role: 'ADMIN' | 'ATENDENTE' | 'TECNICO' | 'CLIENTE',
  email: string,
  name = email,
) {
  return prisma.user.create({
    data: {
      name,
      email,
      role,
      phone: '11988887777',
      passwordHash: await bcrypt.hash(PASSWORD, 4),
    },
  });
}

async function login(email: string) {
  const res = await request(app).post('/v1/auth/login').send({ email, password: PASSWORD });
  return { authorization: `Bearer ${res.body.accessToken as string}` };
}

describe('clientes (equipe)', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('busca por nome, telefone e placa; cliente e técnico não acessam', async () => {
    const maria = await createUser('CLIENTE', 'maria@x.com', 'Maria Souza');
    await prisma.vehicle.create({
      data: {
        userId: maria.id,
        plate: 'ABC1D23',
        make: 'Fiat',
        model: 'Argo',
        year: 2022,
        color: 'Preto',
        category: 'HATCH',
      },
    });
    await createUser('ATENDENTE', 'at@x.com');
    await createUser('TECNICO', 'tec@x.com');
    const at = await login('at@x.com');

    const byName = await request(app).get('/v1/staff/customers?q=maria').set(at);
    expect(byName.body.data).toHaveLength(1);
    expect(byName.body.data[0].passwordHash).toBeUndefined();

    expect((await request(app).get('/v1/staff/customers?q=8888').set(at)).body.data).toHaveLength(
      1,
    );
    expect(
      (await request(app).get('/v1/staff/customers?q=abc-1d23').set(at)).body.data,
    ).toHaveLength(1);
    expect((await request(app).get('/v1/staff/customers?q=zzzz').set(at)).body.data).toHaveLength(
      0,
    );

    expect(
      (
        await request(app)
          .get('/v1/staff/customers?q=maria')
          .set(await login('tec@x.com'))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/v1/staff/customers?q=maria')
          .set(await login('maria@x.com'))
      ).status,
    ).toBe(403);
  });

  it('lista técnicos ativos para atribuição, só para atendente e admin', async () => {
    await createUser('ATENDENTE', 'at@x.com');
    await createUser('TECNICO', 'tec@x.com', 'Técnico Ativo');
    const inactive = await createUser('TECNICO', 'tec2@x.com', 'Técnico Inativo');
    await prisma.user.update({ where: { id: inactive.id }, data: { active: false } });
    await createUser('CLIENTE', 'cli@x.com');

    const res = await request(app)
      .get('/v1/staff/technicians')
      .set(await login('at@x.com'));
    expect(res.status).toBe(200);
    expect(res.body.data.map((t: { name: string }) => t.name)).toEqual(['Técnico Ativo']);
    expect(
      (
        await request(app)
          .get('/v1/staff/technicians')
          .set(await login('cli@x.com'))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/v1/staff/technicians')
          .set(await login('tec@x.com'))
      ).status,
    ).toBe(403);
  });

  it('cadastra cliente de balcão sem senha, que não consegue entrar', async () => {
    await createUser('ATENDENTE', 'at@x.com');
    const at = await login('at@x.com');

    const created = await request(app)
      .post('/v1/staff/customers')
      .set(at)
      .send({ name: 'João Balcão', phone: '(11) 97777-6666', email: 'joao@x.com' });
    expect(created.status).toBe(201);
    expect(created.body.isGuest).toBe(true);
    expect(created.body.phone).toBe('11977776666');

    const guestLogin = await request(app)
      .post('/v1/auth/login')
      .send({ email: 'joao@x.com', password: 'qualquer-senha-123' });
    expect(guestLogin.status).toBe(401);

    // O titular reivindica o cadastro ao se registrar com o mesmo e-mail.
    const claim = await request(app).post('/v1/auth/register').send({
      name: 'João da Silva',
      email: 'joao@x.com',
      phone: '(11) 97777-6666',
      password: 'senha-segura-123',
      acceptTerms: true,
    });
    expect(claim.status).toBe(201);
    expect(claim.body.user.id).toBe(created.body.id);
    expect(await prisma.auditLog.count({ where: { action: 'GUEST_CUSTOMER_CREATED' } })).toBe(1);
  });
});

describe('lembretes, dispositivos e auditoria', () => {
  beforeEach(resetDatabase);

  it('cliente vê e conclui apenas os próprios lembretes', async () => {
    const a = await createUser('CLIENTE', 'a@x.com');
    await createUser('CLIENTE', 'b@x.com');
    const vehicle = await prisma.vehicle.create({
      data: {
        userId: a.id,
        plate: 'ABC1D23',
        make: 'Fiat',
        model: 'Argo',
        year: 2022,
        color: 'Preto',
        category: 'HATCH',
      },
    });
    const reminder = await prisma.maintenanceReminder.create({
      data: {
        userId: a.id,
        vehicleId: vehicle.id,
        title: 'Troca de óleo',
        dueDate: new Date('2031-01-01T00:00:00Z'),
      },
    });

    const authA = await login('a@x.com');
    const authB = await login('b@x.com');
    expect((await request(app).get('/v1/reminders').set(authA)).body.data).toHaveLength(1);
    expect((await request(app).get('/v1/reminders').set(authB)).body.data).toHaveLength(0);
    expect(
      (await request(app).patch(`/v1/reminders/${reminder.id}`).set(authB).send({ status: 'DONE' }))
        .status,
    ).toBe(404);
    expect(
      (await request(app).patch(`/v1/reminders/${reminder.id}`).set(authA).send({ status: 'DONE' }))
        .status,
    ).toBe(204);
    expect((await request(app).get('/v1/reminders').set(authA)).body.data).toHaveLength(0);
  });

  it('registra e remove token de push, reassociando ao novo usuário', async () => {
    const a = await createUser('CLIENTE', 'a@x.com');
    const b = await createUser('CLIENTE', 'b@x.com');
    const token = 'ExponentPushToken[abcdefghijklmnop]';

    expect(
      (
        await request(app)
          .post('/v1/devices')
          .set(await login('a@x.com'))
          .send({ expoPushToken: token, platform: 'android' })
      ).status,
    ).toBe(204);
    expect((await prisma.deviceToken.findFirstOrThrow()).userId).toBe(a.id);

    await request(app)
      .post('/v1/devices')
      .set(await login('b@x.com'))
      .send({ expoPushToken: token, platform: 'android' });
    expect(await prisma.deviceToken.count()).toBe(1);
    expect((await prisma.deviceToken.findFirstOrThrow()).userId).toBe(b.id);

    const invalid = await request(app)
      .post('/v1/devices')
      .set(await login('b@x.com'))
      .send({ expoPushToken: 'qualquer-coisa-aqui', platform: 'android' });
    expect(invalid.status).toBe(400);

    // Só o dono remove o token.
    await request(app)
      .delete(`/v1/devices/${encodeURIComponent(token)}`)
      .set(await login('a@x.com'));
    expect(await prisma.deviceToken.count()).toBe(1);
    await request(app)
      .delete(`/v1/devices/${encodeURIComponent(token)}`)
      .set(await login('b@x.com'));
    expect(await prisma.deviceToken.count()).toBe(0);
  });

  it('auditoria é somente leitura e exclusiva do admin', async () => {
    await createUser('ADMIN', 'adm@x.com');
    await createUser('ATENDENTE', 'at@x.com');
    await prisma.auditLog.create({
      data: { action: 'TESTE', entityType: 'Teste', entityId: '1', reason: 'exemplo' },
    });

    const admin = await request(app)
      .get('/v1/admin/audit-logs?entityType=Teste')
      .set(await login('adm@x.com'));
    expect(admin.status).toBe(200);
    expect(admin.body.data).toHaveLength(1);

    expect(
      (
        await request(app)
          .get('/v1/admin/audit-logs')
          .set(await login('at@x.com'))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete('/v1/admin/audit-logs')
          .set(await login('adm@x.com'))
      ).status,
    ).toBe(404);
  });
});
