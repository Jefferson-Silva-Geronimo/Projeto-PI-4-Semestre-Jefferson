import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '@autocenter/contracts';
import { useState } from 'react';
import type { ZodType } from 'zod';
import '../setupZod';
import { useApi, useAuth } from '../contexts/AuthContext';
import { useSubmit } from './useSubmit';

type Errors = Record<string, string>;

/** Primeiro erro por campo de um parse Zod. */
function collect(schema: ZodType, values: unknown): { ok: boolean; errors: Errors } {
  const result = schema.safeParse(values);
  if (result.success) return { ok: true, errors: {} };
  const errors: Errors = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '_');
    if (!(key in errors)) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

export function useLogin() {
  const { signIn } = useAuth();
  const submit = useSubmit();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});

  async function onSubmit() {
    const found: Errors = {};
    if (!email.trim()) found.email = 'Informe o e-mail.';
    if (!password) found.password = 'Informe a senha.';
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    const parsed = collect(loginSchema, { email, password });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    await submit.run(() => signIn({ email: email.trim().toLowerCase(), password }));
  }

  return {
    email,
    setEmail,
    password,
    setPassword,
    errors,
    formError: submit.error?.message,
    loading: submit.loading,
    onSubmit,
  };
}

export function useRegister() {
  const { signUp } = useAuth();
  const submit = useSubmit();
  const [values, setValues] = useState({ name: '', email: '', phone: '', password: '' });
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  const setField = (key: keyof typeof values) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  async function onSubmit() {
    const parsed = collect(registerSchema, { ...values, acceptTerms });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    await submit.run(() =>
      signUp({ ...values, email: values.email.trim().toLowerCase(), acceptTerms: true }),
    );
  }

  return {
    values,
    setField,
    acceptTerms,
    setAcceptTerms,
    errors: { ...errors, ...submit.serverFieldErrors },
    formError: submit.error?.message,
    loading: submit.loading,
    onSubmit,
  };
}

/** `onResetToken`: servidor sem e-mail transacional libera a troca na hora, devolvendo o token. */
export function useForgotPassword(onResetToken?: (token: string) => void) {
  const api = useApi();
  const submit = useSubmit();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);

  async function onSubmit() {
    const parsed = collect(forgotPasswordSchema, { email });
    if (!parsed.ok) {
      setError(parsed.errors.email ?? 'Informe um e-mail válido.');
      return;
    }
    setError(undefined);
    const result = await submit.run(() =>
      api.post<{ resetToken?: string }>('/v1/auth/forgot-password', {
        email: email.trim().toLowerCase(),
      }),
    );
    if (!result) return;
    const token = result.data?.resetToken;
    if (token && onResetToken) onResetToken(token);
    else setSent(true);
  }

  return {
    email,
    setEmail,
    error,
    formError: submit.error?.message,
    loading: submit.loading,
    sent,
    onSubmit,
  };
}

export function useResetPassword(initialToken?: string) {
  const api = useApi();
  const submit = useSubmit();
  const [token, setToken] = useState(initialToken ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);

  async function onSubmit() {
    const parsed = collect(resetPasswordSchema, { token, password });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    const result = await submit.run(() => api.post('/v1/auth/reset-password', { token, password }));
    if (result) setDone(true);
  }

  return {
    token,
    setToken,
    password,
    setPassword,
    errors,
    formError: submit.error?.message,
    loading: submit.loading,
    done,
    onSubmit,
  };
}
