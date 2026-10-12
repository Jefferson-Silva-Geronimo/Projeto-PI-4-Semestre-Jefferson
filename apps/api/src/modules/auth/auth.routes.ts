import {
  deleteAccountSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '@autocenter/contracts';
import { Router, type RequestHandler } from 'express';
import { validate } from '../../middlewares/validate.js';
import type { AuthService, RequestMeta } from './auth.service.js';

export interface AuthRouterDeps {
  service: AuthService;
  authenticate: RequestHandler;
  /** Limitador para cadastro e login. */
  credentialsLimiter: RequestHandler;
  /** Limitador para recuperação de senha. */
  recoveryLimiter: RequestHandler;
}

const GENERIC_RECOVERY_MESSAGE =
  'Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.';

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const { service, authenticate, credentialsLimiter, recoveryLimiter } = deps;
  const router = Router();

  const meta = (req: Parameters<RequestHandler>[0]): RequestMeta => ({
    userAgent: req.header('user-agent'),
    ip: req.ip,
  });

  router.post('/register', credentialsLimiter, validate(registerSchema), async (req, res) => {
    res.status(201).json(await service.register(req.body, meta(req)));
  });

  router.post('/login', credentialsLimiter, validate(loginSchema), async (req, res) => {
    res.json(await service.login(req.body, meta(req)));
  });

  router.post('/refresh', credentialsLimiter, validate(refreshTokenSchema), async (req, res) => {
    res.json(await service.refresh(req.body.refreshToken, meta(req)));
  });

  router.post('/logout', validate(refreshTokenSchema), async (req, res) => {
    await service.logout(req.body.refreshToken);
    res.status(204).end();
  });

  router.post('/logout-all', authenticate, async (req, res) => {
    await service.logoutAll(req.user!.id);
    res.status(204).end();
  });

  router.post(
    '/forgot-password',
    recoveryLimiter,
    validate(forgotPasswordSchema),
    async (req, res) => {
      const { resetToken } = await service.forgotPassword(req.body.email);
      // Modo `email`: resposta idêntica exista ou não a conta (anti-enumeração, F1).
      res.json({ message: GENERIC_RECOVERY_MESSAGE, ...(resetToken ? { resetToken } : {}) });
    },
  );

  router.post(
    '/reset-password',
    recoveryLimiter,
    validate(resetPasswordSchema),
    async (req, res) => {
      await service.resetPassword(req.body.token, req.body.password);
      res.json({ message: 'Senha redefinida. Entre com a nova senha.' });
    },
  );

  router.get('/me', authenticate, async (req, res) => {
    res.json({ user: await service.getProfile(req.user!.id) });
  });

  router.patch('/me', authenticate, validate(updateProfileSchema), async (req, res) => {
    res.json(await service.updateProfile(req.user!.id, req.body, meta(req)));
  });

  router.delete('/me', authenticate, validate(deleteAccountSchema), async (req, res) => {
    await service.deleteAccount(req.user!.id, req.body.password);
    res.status(204).end();
  });

  router.get('/me/export', authenticate, async (req, res) => {
    res.json(await service.exportData(req.user!.id));
  });

  return router;
}
