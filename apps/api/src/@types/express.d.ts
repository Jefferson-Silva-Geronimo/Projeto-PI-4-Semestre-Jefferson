import type { UserRole } from '@autocenter/contracts';

declare global {
  namespace Express {
    interface Request {
      id: string;
      user?: { id: string; role: UserRole };
    }
  }
}

export {};
