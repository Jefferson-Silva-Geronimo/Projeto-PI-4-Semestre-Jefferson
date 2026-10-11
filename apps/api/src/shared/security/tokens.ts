import { createHash, randomBytes } from 'node:crypto';

/** Token opaco aleatório (256 bits) para refresh e redefinição de senha. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Hash determinístico: só o hash é guardado no banco. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
