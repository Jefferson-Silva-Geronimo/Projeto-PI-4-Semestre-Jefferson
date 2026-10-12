import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3333),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1),
    DIRECT_URL: z.string().min(1).optional(),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter ao menos 32 caracteres.'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).default(30),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    TRUST_PROXY: booleanString,
    APP_TIMEZONE: z.string().default('America/Sao_Paulo'),
    BCRYPT_COST: z.coerce.number().int().min(4).max(15).default(12),
    /** Desligue em instâncias que não devem executar tarefas agendadas. */
    JOBS_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    TERMS_VERSION: z.string().default('1.0'),
    /** Link base do e-mail de redefinição; o app abre via deep link. */
    APP_RESET_URL: z.string().default('autocenter://reset-password'),
    /**
     * `email` (padrão): o link de redefinição só sai por e-mail.
     * `direct`: sem e-mail transacional, confirma que o e-mail existe e libera a troca na hora.
     * Qualquer pessoa que conheça o e-mail redefine a senha: use só até integrar o e-mail.
     */
    PASSWORD_RESET_MODE: z.enum(['email', 'direct']).default('email'),
    /** Integração de e-mail (opcional): sem chave, o envio apenas registra no log em desenvolvimento. */
    /** Mercado Pago (opcional até o negócio informar as credenciais). */
    MERCADOPAGO_ACCESS_TOKEN: z.string().min(1).optional(),
    MERCADOPAGO_WEBHOOK_SECRET: z.string().min(1).optional(),
    MERCADOPAGO_RETURN_URL: z.string().default('autocenter://payment-return'),
    MERCADOPAGO_WEBHOOK_URL: z.string().optional(),
    /** Push via Expo: ligue em produção quando o app estiver publicado. */
    PUSH_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    EXPO_ACCESS_TOKEN: z.string().min(1).optional(),
    EMAIL_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(3).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (env.MERCADOPAGO_ACCESS_TOKEN && !env.MERCADOPAGO_WEBHOOK_SECRET) {
        ctx.addIssue({
          code: 'custom',
          path: ['MERCADOPAGO_WEBHOOK_SECRET'],
          message: 'Informe MERCADOPAGO_WEBHOOK_SECRET para validar a assinatura do webhook.',
        });
      }
      if (env.BCRYPT_COST < 12) {
        ctx.addIssue({
          code: 'custom',
          path: ['BCRYPT_COST'],
          message: 'Em produção, BCRYPT_COST deve ser ao menos 12.',
        });
      }
      if (env.CORS_ORIGINS.length === 0 || env.CORS_ORIGINS.includes('*')) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGINS'],
          message: 'Em produção, informe uma lista explícita de origens (sem "*").',
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Valida as variáveis de ambiente; lança erro descritivo se inválidas. */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Variáveis vazias (ex.: EMAIL_API_KEY=) valem como ausentes.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${problems}`);
  }
  return result.data;
}
