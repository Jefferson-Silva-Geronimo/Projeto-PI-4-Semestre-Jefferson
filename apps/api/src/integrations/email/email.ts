import type { Logger } from 'pino';
import type { Env } from '../../config/env.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/**
 * Sem provedor configurado: não envia nada. Em desenvolvimento o conteúdo vai para o log para
 * permitir testar o fluxo (ex.: link de redefinição) sem custo.
 */
export class ConsoleEmailSender implements EmailSender {
  constructor(
    private readonly logger: Logger,
    private readonly logBody: boolean,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    this.logger.info(
      { subject: message.subject, ...(this.logBody ? { to: message.to, text: message.text } : {}) },
      'E-mail não enviado (EMAIL_API_KEY ausente)',
    );
  }
}

/** Provedor transacional via API HTTP do Resend (https://resend.com/docs/api-reference/emails). */
export class ResendEmailSender implements EmailSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const response = await this.fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
    });
    if (!response.ok) {
      throw new Error(`Falha ao enviar e-mail (HTTP ${response.status}).`);
    }
  }
}

export function createEmailSender(
  env: Pick<Env, 'EMAIL_API_KEY' | 'EMAIL_FROM' | 'NODE_ENV'>,
  logger: Logger,
): EmailSender {
  if (env.EMAIL_API_KEY && env.EMAIL_FROM) {
    return new ResendEmailSender(env.EMAIL_API_KEY, env.EMAIL_FROM);
  }
  return new ConsoleEmailSender(logger, env.NODE_ENV === 'development');
}
