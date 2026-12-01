import type { Role } from '@quizpulse/shared';

export interface AuthenticatedPrincipal {
  id: string;
  email: string;
  username: string;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: AuthenticatedPrincipal;
    }
  }
}
