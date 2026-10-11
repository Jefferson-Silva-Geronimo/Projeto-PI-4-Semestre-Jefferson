import type { Logger } from 'pino';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface PushSender {
  /** Devolve os tokens que o provedor recusou como inválidos (para limpeza). */
  send(messages: PushMessage[]): Promise<string[]>;
}

const ENDPOINT = 'https://exp.host/--/api/v2/push/send';

/** Expo Push: não exige credenciais para enviar a tokens do próprio projeto Expo. */
export class ExpoPushSender implements PushSender {
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly accessToken?: string,
  ) {}

  async send(messages: PushMessage[]): Promise<string[]> {
    if (messages.length === 0) return [];
    const response = await this.fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
      },
      body: JSON.stringify(
        messages.map((m) => ({
          to: m.to,
          title: m.title,
          body: m.body,
          data: m.data,
          sound: 'default',
        })),
      ),
    });
    if (!response.ok) throw new Error(`Expo Push respondeu HTTP ${response.status}.`);

    const result = (await response.json()) as {
      data?: { status: string; details?: { error?: string } }[];
    };
    const invalid: string[] = [];
    result.data?.forEach((ticket, index) => {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
        const token = messages[index]?.to;
        if (token) invalid.push(token);
      }
    });
    return invalid;
  }
}

/** Sem push configurado (ou em testes): nada é enviado, apenas registrado. */
export class NoopPushSender implements PushSender {
  constructor(private readonly logger?: Logger) {}

  async send(messages: PushMessage[]): Promise<string[]> {
    this.logger?.debug({ count: messages.length }, 'Push não enviado (desativado)');
    return [];
  }
}

export function createPushSender(
  env: { PUSH_ENABLED: boolean; EXPO_ACCESS_TOKEN?: string },
  logger: Logger,
): PushSender {
  return env.PUSH_ENABLED
    ? new ExpoPushSender(fetch, env.EXPO_ACCESS_TOKEN)
    : new NoopPushSender(logger);
}
