import { pino, type Logger } from 'pino';
import type { Env } from './env.js';

export function createLogger(env: Pick<Env, 'LOG_LEVEL' | 'NODE_ENV'>): Logger {
  return pino({
    level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
    // Logs sem dado pessoal (RNF-05).
    redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token'],
  });
}
