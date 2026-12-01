import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Role } from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';

/**
 * Enforces that req.user holds one of the allowed RBAC roles.
 */
export function requireRoles(...allowedRoles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(Errors.unauthorized());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(Errors.forbidden('Insufficient role permissions'));
    }
    return next();
  };
}

/**
 * Checks whether the current principal owns the target resource or is an ADMIN.
 */
export function assertOwnerOrAdmin(
  principal: { id: string; role: Role } | undefined,
  ownerId: string,
): void {
  if (!principal) {
    throw Errors.unauthorized();
  }
  if (principal.role !== 'ADMIN' && principal.id !== ownerId) {
    throw Errors.forbidden('You do not own this resource');
  }
}
