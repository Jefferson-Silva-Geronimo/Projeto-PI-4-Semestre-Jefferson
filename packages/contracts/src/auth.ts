import { z } from 'zod';
import { USER_ROLES } from './enums.js';

// Lista curta; a API pode estender. Comparação em minúsculas.
const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'senha123',
  'senha1234',
  'qwerty123',
  'qwertyuiop',
  'abc12345',
  'iloveyou',
  '11111111',
  '00000000',
  'admin123',
  'mudar123',
  'brasil123',
  'corinthians',
  'flamengo123',
]);

export const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter ao menos 8 caracteres.')
  .max(72, 'A senha deve ter no máximo 72 caracteres.')
  .refine((value) => !COMMON_PASSWORDS.has(value.toLowerCase()), {
    message: 'Essa senha é muito comum. Escolha outra.',
  });

/** Telefone brasileiro com DDD, 10 ou 11 dígitos; guarda só dígitos. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(
    z.string().regex(/^[1-9][1-9][0-9]{8,9}$/, 'Informe o telefone com DDD (10 ou 11 dígitos).'),
  );

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('E-mail inválido.'));

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(100),
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    acceptTerms: z.literal(true, { error: 'É preciso aceitar os termos e a privacidade.' }),
  })
  .strict();
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z
  .object({ email: emailSchema, password: z.string().min(1).max(200) })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshTokenSchema = z.object({ refreshToken: z.string().min(20).max(200) }).strict();
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema }).strict();
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({ token: z.string().min(20).max(200), password: passwordSchema })
  .strict();
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: phoneSchema.optional(),
    currentPassword: z.string().min(1).max(200).optional(),
    newPassword: passwordSchema.optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  })
  .refine((data) => !data.newPassword || !!data.currentPassword, {
    message: 'Informe a senha atual para trocar a senha.',
    path: ['currentPassword'],
  });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const deleteAccountSchema = z.object({ password: z.string().min(1).max(200) }).strict();
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

export const authUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  role: z.enum(USER_ROLES),
  isGuest: z.boolean(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}
