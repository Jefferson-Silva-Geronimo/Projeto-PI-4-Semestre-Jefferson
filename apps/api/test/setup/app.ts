import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import { parseEnv, type Env } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import type { EmailMessage, EmailSender } from '../../src/integrations/email/email.js';
import { prisma } from './db.js';

export class FakeEmailSender implements EmailSender {
  readonly sent: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
  }
}

export function testEnv(overrides: Record<string, string> = {}): Env {
  return parseEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://unused',
    JWT_SECRET: 'test-secret-test-secret-test-secret-123456',
    BCRYPT_COST: '4',
    CORS_ORIGINS: 'http://localhost:8081',
    ...overrides,
  });
}

export function buildTestApp(
  options: { env?: Env; emailSender?: FakeEmailSender; now?: () => Date } = {},
): {
  app: Express;
  emailSender: FakeEmailSender;
  env: Env;
} {
  const env = options.env ?? testEnv();
  const emailSender = options.emailSender ?? new FakeEmailSender();
  const app = createApp({
    env,
    logger: createLogger(env),
    prisma,
    emailSender,
    health: { checkReadiness: async () => undefined },
    now: options.now,
  });
  return { app, emailSender, env };
}
