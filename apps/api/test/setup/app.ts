import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import { parseEnv, type Env } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import type { EmailMessage, EmailSender } from '../../src/integrations/email/email.js';
import type {
  PaymentGateway,
  PaymentInfo,
  PreferenceInput,
  WebhookCredentials,
} from '../../src/integrations/payments/gateway.js';
import { prisma } from './db.js';

/** Gateway controlável: guarda preferências, simula pagamentos e falhas. */
export class FakeGateway implements PaymentGateway {
  readonly preferences: PreferenceInput[] = [];
  readonly payments = new Map<string, PaymentInfo>();
  failCreate = false;

  async createPreference(input: PreferenceInput) {
    if (this.failCreate) throw new Error('gateway indisponível');
    this.preferences.push(input);
    return {
      preferenceId: `pref-${this.preferences.length}`,
      initPoint: `https://pagamento.exemplo/${input.orderId}`,
    };
  }

  async getPayment(id: string): Promise<PaymentInfo> {
    const payment = this.payments.get(id);
    if (!payment) throw new Error('pagamento desconhecido');
    return payment;
  }

  verifyWebhook({ signatureHeader }: WebhookCredentials): boolean {
    return signatureHeader === 'valid';
  }
}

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
  options: {
    env?: Env;
    emailSender?: FakeEmailSender;
    gateway?: FakeGateway;
    now?: () => Date;
  } = {},
): {
  app: Express;
  emailSender: FakeEmailSender;
  gateway: FakeGateway;
  env: Env;
} {
  const env = options.env ?? testEnv();
  const emailSender = options.emailSender ?? new FakeEmailSender();
  const gateway = options.gateway ?? new FakeGateway();
  const app = createApp({
    env,
    logger: createLogger(env),
    prisma,
    emailSender,
    gateway,
    health: { checkReadiness: async () => undefined },
    now: options.now,
  });
  return { app, emailSender, gateway, env };
}
