import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Logger } from 'pino';
import type { Env } from '../../config/env.js';
import { AppError } from '../../shared/errors/AppError.js';

export interface PreferenceItem {
  title: string;
  quantity: number;
  unitPriceInCents: number;
}

export interface PreferenceInput {
  orderId: string;
  externalReference: string;
  items: PreferenceItem[];
  expiresAt: Date;
}

export interface PaymentInfo {
  id: string;
  /** Status bruto do provedor (approved, rejected, pending...). */
  status: string;
  externalReference: string | null;
  amountInCents: number;
  methodType: string | null;
}

export interface WebhookCredentials {
  signatureHeader?: string;
  requestId?: string;
  dataId?: string;
}

export interface PaymentGateway {
  createPreference(input: PreferenceInput): Promise<{ preferenceId: string; initPoint: string }>;
  getPayment(providerPaymentId: string): Promise<PaymentInfo>;
  verifyWebhook(credentials: WebhookCredentials): boolean;
}

interface MercadoPagoConfig {
  accessToken: string;
  webhookSecret?: string;
  returnUrl: string;
  webhookUrl?: string;
}

const API = 'https://api.mercadopago.com';

/** Checkout Pro do Mercado Pago. Nenhum dado de cartão passa pelo servidor. */
export class MercadoPagoGateway implements PaymentGateway {
  constructor(
    private readonly config: MercadoPagoConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private headers() {
    return {
      Authorization: `Bearer ${this.config.accessToken}`,
      'Content-Type': 'application/json',
    };
  }

  async createPreference(input: PreferenceInput) {
    const back = (status: string) =>
      `${this.config.returnUrl}${this.config.returnUrl.includes('?') ? '&' : '?'}orderId=${input.orderId}&status=${status}`;

    const response = await this.fetchImpl(`${API}/checkout/preferences`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        items: input.items.map((item) => ({
          title: item.title,
          quantity: item.quantity,
          unit_price: item.unitPriceInCents / 100,
          currency_id: 'BRL',
        })),
        external_reference: input.externalReference,
        notification_url: this.config.webhookUrl,
        back_urls: { success: back('success'), failure: back('failure'), pending: back('pending') },
        expires: true,
        expiration_date_to: input.expiresAt.toISOString(),
      }),
    });
    if (!response.ok) throw new Error(`Mercado Pago respondeu HTTP ${response.status}.`);
    const body = (await response.json()) as { id: string; init_point: string };
    return { preferenceId: body.id, initPoint: body.init_point };
  }

  async getPayment(providerPaymentId: string): Promise<PaymentInfo> {
    const response = await this.fetchImpl(
      `${API}/v1/payments/${encodeURIComponent(providerPaymentId)}`,
      { headers: this.headers() },
    );
    if (!response.ok) throw new Error(`Mercado Pago respondeu HTTP ${response.status}.`);
    const body = (await response.json()) as {
      id: number | string;
      status: string;
      external_reference?: string | null;
      transaction_amount: number;
      payment_type_id?: string | null;
    };
    return {
      id: String(body.id),
      status: body.status,
      externalReference: body.external_reference ?? null,
      amountInCents: Math.round(body.transaction_amount * 100),
      methodType: body.payment_type_id ?? null,
    };
  }

  /** Valida `x-signature` (ts + v1 HMAC-SHA256) conforme a documentação do Mercado Pago. */
  verifyWebhook({ signatureHeader, requestId, dataId }: WebhookCredentials): boolean {
    const secret = this.config.webhookSecret;
    if (!secret || !signatureHeader || !dataId) return false;

    const parts = Object.fromEntries(
      signatureHeader.split(',').map((part) => {
        const [key, ...value] = part.trim().split('=');
        return [key, value.join('=')];
      }),
    ) as Record<string, string | undefined>;
    if (!parts.ts || !parts.v1) return false;

    const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
    const manifest = `id:${id};request-id:${requestId ?? ''};ts:${parts.ts};`;
    const expected = createHmac('sha256', secret).update(manifest).digest('hex');

    const a = Buffer.from(expected);
    const b = Buffer.from(parts.v1);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

/** Desenvolvimento sem credenciais: não chama a rede; pagamento é aprovado manualmente em testes. */
export class MockPaymentGateway implements PaymentGateway {
  async createPreference(input: PreferenceInput) {
    return {
      preferenceId: `mock-${randomUUID()}`,
      initPoint: `autocenter://payment-return?orderId=${input.orderId}&status=mock`,
    };
  }

  async getPayment(): Promise<PaymentInfo> {
    throw new AppError(
      'Gateway de pagamento de teste não consulta pagamentos.',
      501,
      'NOT_IMPLEMENTED',
    );
  }

  verifyWebhook(): boolean {
    return false;
  }
}

/** Produção sem credenciais: falha clara em vez de simular cobrança. */
export class DisabledPaymentGateway implements PaymentGateway {
  async createPreference(): Promise<never> {
    throw new AppError('Pagamento online indisponível no momento.', 503, 'PAYMENT_NOT_CONFIGURED');
  }

  async getPayment(): Promise<never> {
    throw new AppError('Pagamento online indisponível.', 503, 'PAYMENT_NOT_CONFIGURED');
  }

  verifyWebhook(): boolean {
    return false;
  }
}

export function createPaymentGateway(
  env: Pick<
    Env,
    | 'NODE_ENV'
    | 'MERCADOPAGO_ACCESS_TOKEN'
    | 'MERCADOPAGO_WEBHOOK_SECRET'
    | 'MERCADOPAGO_RETURN_URL'
    | 'MERCADOPAGO_WEBHOOK_URL'
  >,
  logger: Logger,
): PaymentGateway {
  if (env.MERCADOPAGO_ACCESS_TOKEN) {
    return new MercadoPagoGateway({
      accessToken: env.MERCADOPAGO_ACCESS_TOKEN,
      webhookSecret: env.MERCADOPAGO_WEBHOOK_SECRET,
      returnUrl: env.MERCADOPAGO_RETURN_URL,
      webhookUrl: env.MERCADOPAGO_WEBHOOK_URL,
    });
  }
  if (env.NODE_ENV === 'production') {
    logger.warn('MERCADOPAGO_ACCESS_TOKEN ausente: checkout online desativado.');
    return new DisabledPaymentGateway();
  }
  logger.warn('MERCADOPAGO_ACCESS_TOKEN ausente: usando gateway de teste.');
  return new MockPaymentGateway();
}
