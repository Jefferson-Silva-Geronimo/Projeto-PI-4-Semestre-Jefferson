import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createLogger } from '../src/config/logger.js';
import { FakeEmailSender, FakeGateway, testEnv } from './setup/app.js';
import { prisma } from './setup/db.js';

const env = testEnv();

function build(checkReadiness: () => Promise<void> = async () => undefined) {
  return createApp({
    env,
    logger: createLogger(env),
    prisma,
    emailSender: new FakeEmailSender(),
    gateway: new FakeGateway(),
    health: { checkReadiness },
  });
}

describe('infraestrutura da API', () => {
  it('GET /health responde ok e devolve x-request-id', async () => {
    const res = await request(build()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('GET /ready responde 503 quando a dependência falha', async () => {
    const res = await request(
      build(async () => {
        throw new Error('db down');
      }),
    ).get('/ready');
    expect(res.status).toBe(503);
  });

  it('rota inexistente usa o envelope de erro único', async () => {
    const res = await request(build()).get('/nao-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('JSON malformado vira 400 INVALID_JSON', async () => {
    const res = await request(build())
      .post('/v1/qualquer')
      .set('content-type', 'application/json')
      .send('{ invalido');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('não expõe x-powered-by', async () => {
    const res = await request(build()).get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
