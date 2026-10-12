import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDatabase } from '../setup/db.js';
import { buildTestApp, testEnv } from '../setup/app.js';

const credentials = {
  name: 'Maria Silva',
  email: 'maria@example.com',
  phone: '(11) 91234-5678',
  password: 'senha-segura-123',
  acceptTerms: true,
};

function setup() {
  return buildTestApp();
}

async function register(app: ReturnType<typeof setup>['app'], overrides = {}) {
  return request(app)
    .post('/v1/auth/register')
    .send({ ...credentials, ...overrides });
}

describe('auth', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  describe('cadastro', () => {
    it('cria a conta, normaliza o telefone e grava o aceite dos termos', async () => {
      const { app } = setup();
      const res = await register(app);
      expect(res.status).toBe(201);
      expect(res.body.accessToken).toBeTruthy();
      expect(res.body.refreshToken).toBeTruthy();
      expect(res.body.user).toMatchObject({
        email: 'maria@example.com',
        phone: '11912345678',
        role: 'CLIENTE',
      });
      const user = await prisma.user.findUniqueOrThrow({ where: { email: credentials.email } });
      expect(user.termsAcceptedAt).toBeTruthy();
      expect(user.termsVersion).toBe('1.0');
      expect(user.passwordHash).not.toBe(credentials.password);
    });

    it('rejeita e-mail repetido com EMAIL_IN_USE', async () => {
      const { app } = setup();
      await register(app);
      const res = await register(app);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_IN_USE');
    });

    it('exige aceite dos termos, senha forte e rejeita campos extras', async () => {
      const { app } = setup();
      expect((await register(app, { acceptTerms: false })).status).toBe(400);
      expect((await register(app, { password: '12345678' })).status).toBe(400);
      expect((await register(app, { password: 'curta' })).status).toBe(400);
      expect((await register(app, { role: 'ADMIN' })).status).toBe(400);
    });

    it('não permite virar ADMIN pelo cadastro', async () => {
      const { app } = setup();
      const res = await register(app);
      expect(res.body.user.role).toBe('CLIENTE');
    });

    it('titular reivindica o pré-cadastro de balcão com o mesmo e-mail', async () => {
      const { app } = setup();
      const guest = await prisma.user.create({
        data: { name: 'Balcão', email: credentials.email, isGuest: true },
      });
      const res = await register(app);
      expect(res.status).toBe(201);
      expect(res.body.user.id).toBe(guest.id);
      expect(res.body.user.isGuest).toBe(false);
    });
  });

  describe('login', () => {
    it('devolve a mesma resposta para e-mail inexistente e senha errada', async () => {
      const { app } = setup();
      await register(app);
      const wrongPassword = await request(app)
        .post('/v1/auth/login')
        .send({ email: credentials.email, password: 'outra-senha-123' });
      const unknownEmail = await request(app)
        .post('/v1/auth/login')
        .send({ email: 'ninguem@example.com', password: 'outra-senha-123' });
      expect(wrongPassword.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(wrongPassword.body).toEqual(unknownEmail.body);
      expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('autentica e permite acessar /auth/me', async () => {
      const { app } = setup();
      await register(app);
      const login = await request(app)
        .post('/v1/auth/login')
        .send({ email: credentials.email, password: credentials.password });
      expect(login.status).toBe(200);
      const me = await request(app)
        .get('/v1/auth/me')
        .set('authorization', `Bearer ${login.body.accessToken}`);
      expect(me.status).toBe(200);
      expect(me.body.user.email).toBe(credentials.email);
    });

    it('bloqueia usuário desativado imediatamente (F7)', async () => {
      const { app } = setup();
      const reg = await register(app);
      await prisma.user.update({ where: { id: reg.body.user.id }, data: { active: false } });
      const me = await request(app)
        .get('/v1/auth/me')
        .set('authorization', `Bearer ${reg.body.accessToken}`);
      expect(me.status).toBe(401);
      const login = await request(app)
        .post('/v1/auth/login')
        .send({ email: credentials.email, password: credentials.password });
      expect(login.status).toBe(401);
    });
  });

  describe('proteção de rotas', () => {
    it('exige Bearer e rejeita token inválido', async () => {
      const { app } = setup();
      expect((await request(app).get('/v1/auth/me')).status).toBe(401);
      const bad = await request(app).get('/v1/auth/me').set('authorization', 'Bearer abc');
      expect(bad.status).toBe(401);
    });
  });

  describe('refresh token', () => {
    it('rotaciona o token e invalida o anterior', async () => {
      const { app } = setup();
      const reg = await register(app);
      const first = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: reg.body.refreshToken });
      expect(first.status).toBe(200);
      expect(first.body.refreshToken).not.toBe(reg.body.refreshToken);
    });

    it('reutilização revoga toda a família (TOKEN_REUSED)', async () => {
      const { app } = setup();
      const reg = await register(app);
      const rotated = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: reg.body.refreshToken });
      const replay = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: reg.body.refreshToken });
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe('TOKEN_REUSED');
      // O token novo da mesma família também deixa de valer.
      const afterReplay = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: rotated.body.refreshToken });
      expect(afterReplay.status).toBe(401);
    });

    it('guarda apenas o hash do refresh token', async () => {
      const { app } = setup();
      const reg = await register(app);
      const stored = await prisma.refreshToken.findMany();
      expect(stored).toHaveLength(1);
      expect(stored[0]?.tokenHash).not.toBe(reg.body.refreshToken);
    });

    it('logout revoga o refresh token', async () => {
      const { app } = setup();
      const reg = await register(app);
      const out = await request(app)
        .post('/v1/auth/logout')
        .send({ refreshToken: reg.body.refreshToken });
      expect(out.status).toBe(204);
      const again = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: reg.body.refreshToken });
      expect(again.status).toBe(401);
    });

    it('logout-all invalida access tokens e refresh tokens', async () => {
      const { app } = setup();
      const reg = await register(app);
      const out = await request(app)
        .post('/v1/auth/logout-all')
        .set('authorization', `Bearer ${reg.body.accessToken}`);
      expect(out.status).toBe(204);
      const me = await request(app)
        .get('/v1/auth/me')
        .set('authorization', `Bearer ${reg.body.accessToken}`);
      expect(me.status).toBe(401);
      const refresh = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: reg.body.refreshToken });
      expect(refresh.status).toBe(401);
    });
  });

  describe('recuperação de senha', () => {
    it('no modo direct confirma o e-mail e permite trocar a senha sem enviar e-mail', async () => {
      const { app, emailSender } = buildTestApp({
        env: testEnv({ PASSWORD_RESET_MODE: 'direct' }),
      });
      await register(app);

      const unknown = await request(app)
        .post('/v1/auth/forgot-password')
        .send({ email: 'ninguem@example.com' });
      expect(unknown.status).toBe(404);
      expect(unknown.body.error.code).toBe('EMAIL_NOT_FOUND');

      const known = await request(app)
        .post('/v1/auth/forgot-password')
        .send({ email: credentials.email });
      expect(known.status).toBe(200);
      expect(known.body.resetToken).toBeTruthy();
      expect(emailSender.sent).toHaveLength(0);

      const reset = await request(app)
        .post('/v1/auth/reset-password')
        .send({ token: known.body.resetToken, password: 'nova-senha-456' });
      expect(reset.status).toBe(200);
      const login = await request(app)
        .post('/v1/auth/login')
        .send({ email: credentials.email, password: 'nova-senha-456' });
      expect(login.status).toBe(200);
    });

    it('responde igual para conta existente e inexistente e nunca devolve o token (F1)', async () => {
      const { app, emailSender } = setup();
      await register(app);
      const known = await request(app)
        .post('/v1/auth/forgot-password')
        .send({ email: credentials.email });
      const unknown = await request(app)
        .post('/v1/auth/forgot-password')
        .send({ email: 'ninguem@example.com' });
      expect(known.status).toBe(200);
      expect(known.body).toEqual(unknown.body);
      expect(JSON.stringify(known.body)).not.toMatch(/token/i);
      expect(emailSender.sent).toHaveLength(1);
      expect(emailSender.sent[0]?.to).toBe(credentials.email);
    });

    it('redefine com o token do e-mail, uma única vez, e encerra sessões', async () => {
      const { app, emailSender } = setup();
      const reg = await register(app);
      await request(app).post('/v1/auth/forgot-password').send({ email: credentials.email });
      const token = /token=([^\s&]+)/.exec(emailSender.sent[0]?.text ?? '')?.[1];
      expect(token).toBeTruthy();

      const stored = await prisma.passwordResetToken.findFirstOrThrow();
      expect(stored.tokenHash).not.toBe(token);

      const reset = await request(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: 'nova-senha-456' });
      expect(reset.status).toBe(200);

      const reuse = await request(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: 'outra-senha-789' });
      expect(reuse.status).toBe(400);
      expect(reuse.body.error.code).toBe('INVALID_RESET_TOKEN');

      const oldRefresh = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: reg.body.refreshToken });
      expect(oldRefresh.status).toBe(401);

      const login = await request(app)
        .post('/v1/auth/login')
        .send({ email: credentials.email, password: 'nova-senha-456' });
      expect(login.status).toBe(200);
    });

    it('rejeita token expirado', async () => {
      const { app, emailSender } = setup();
      await register(app);
      await request(app).post('/v1/auth/forgot-password').send({ email: credentials.email });
      const token = /token=([^\s&]+)/.exec(emailSender.sent[0]?.text ?? '')?.[1];
      await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(0) } });
      const res = await request(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: 'nova-senha-456' });
      expect(res.status).toBe(400);
    });
  });

  describe('perfil e LGPD', () => {
    it('troca a senha exigindo a atual e devolve nova sessão', async () => {
      const { app } = setup();
      const reg = await register(app);
      const auth = { authorization: `Bearer ${reg.body.accessToken}` };
      const wrong = await request(app)
        .patch('/v1/auth/me')
        .set(auth)
        .send({ currentPassword: 'errada-123456', newPassword: 'nova-senha-456' });
      expect(wrong.status).toBe(400);
      const ok = await request(app)
        .patch('/v1/auth/me')
        .set(auth)
        .send({ currentPassword: credentials.password, newPassword: 'nova-senha-456' });
      expect(ok.status).toBe(200);
      expect(ok.body.session.accessToken).toBeTruthy();
      const oldAccess = await request(app).get('/v1/auth/me').set(auth);
      expect(oldAccess.status).toBe(401);
    });

    it('exporta os dados sem hash de senha', async () => {
      const { app } = setup();
      const reg = await register(app);
      const res = await request(app)
        .get('/v1/auth/me/export')
        .set('authorization', `Bearer ${reg.body.accessToken}`);
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(credentials.email);
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('exclui a conta anonimizando dados pessoais e placas', async () => {
      const { app } = setup();
      const reg = await register(app);
      await prisma.vehicle.create({
        data: {
          userId: reg.body.user.id,
          plate: 'ABC1D23',
          make: 'Fiat',
          model: 'Argo',
          year: 2022,
          color: 'Preto',
          category: 'HATCH',
        },
      });
      const res = await request(app)
        .delete('/v1/auth/me')
        .set('authorization', `Bearer ${reg.body.accessToken}`)
        .send({ password: credentials.password });
      expect(res.status).toBe(204);

      const user = await prisma.user.findUniqueOrThrow({ where: { id: reg.body.user.id } });
      expect(user).toMatchObject({ email: null, phone: null, passwordHash: null, active: false });
      expect(user.deletedAt).toBeTruthy();
      const vehicle = await prisma.vehicle.findFirstOrThrow({ where: { userId: user.id } });
      expect(vehicle.plate).not.toBe('ABC1D23');

      // E-mail liberado para novo cadastro.
      expect((await register(app)).status).toBe(201);
    });

    it('bloqueia exclusão com agendamento em aberto', async () => {
      const { app } = setup();
      const reg = await register(app);
      const vehicle = await prisma.vehicle.create({
        data: {
          userId: reg.body.user.id,
          plate: 'ABC1D23',
          make: 'Fiat',
          model: 'Argo',
          year: 2022,
          color: 'Preto',
          category: 'HATCH',
        },
      });
      const bay = await prisma.bay.create({ data: { name: 'Lavagem 1', type: 'WASH' } });
      await prisma.appointment.create({
        data: {
          customerId: reg.body.user.id,
          vehicleId: vehicle.id,
          bayId: bay.id,
          startsAt: new Date('2030-01-01T12:00:00Z'),
          endsAt: new Date('2030-01-01T13:00:00Z'),
          durationMinutes: 60,
          totalInCents: 5000,
        },
      });
      const res = await request(app)
        .delete('/v1/auth/me')
        .set('authorization', `Bearer ${reg.body.accessToken}`)
        .send({ password: credentials.password });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ACCOUNT_HAS_OPEN_ACTIVITY');
    });
  });
});
