import type { Role } from '../shared/index.js';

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
