import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '../shared/index.js';
import { env } from '../config/env.js';
import { Errors } from '../lib/errors.js';

export interface AccessTokenClaims {
  sub: string;
  email: string;
  username: string;
  role: Role;
}

export interface UserStatusLookup {
  findUserStatusById(userId: string): Promise<'ACTIVE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | null>;
}

export function verifyAccessToken(token: string, secret: string = env.JWT_ACCESS_SECRET): AccessTokenClaims {
  const decoded = jwt.verify(token, secret);
  if (!decoded || typeof decoded === 'string' || !decoded.sub) {
    throw Errors.unauthorized('Invalid access token');
  }
  return decoded as unknown as AccessTokenClaims;
}

export function createAuthenticateMiddleware(
  userLookup?: UserStatusLookup,
  secret: string = env.JWT_ACCESS_SECRET,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const header = req.header('authorization');
      if (!header || !header.startsWith('Bearer ')) {
        return next(Errors.unauthorized('Missing bearer access token'));
      }
      const token = header.slice('Bearer '.length).trim();
      const claims = verifyAccessToken(token, secret);

      if (userLookup) {
        const status = await userLookup.findUserStatusById(claims.sub);
        if (!status) {
          return next(Errors.unauthorized('Account no longer exists'));
        }
        if (status === 'SUSPENDED') {
          return next(Errors.accountSuspended());
        }
        if (status === 'PENDING') {
          return next(Errors.forbidden('Your account is awaiting Super Admin approval.'));
        }
        if (status === 'REJECTED') {
          return next(Errors.forbidden('Your account registration was rejected.'));
        }
      }

      req.user = {
        id: claims.sub,
        email: claims.email,
        username: claims.username,
        role: claims.role,
      };
      return next();
    } catch (err) {
      if (err instanceof Error && (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError')) {
        return next(Errors.unauthorized('Invalid or expired access token'));
      }
      return next(err);
    }
  };
}

/**
 * Blocks access to protected feature endpoints when the authenticated user
 * has not set an email address in their profile.
 */
export const requireEmail: RequestHandler = (req, _res, next) => {
  if (!req.user?.email?.trim()) {
    return next(Errors.forbidden('Email ID is required in your profile before using this feature.'));
  }
  return next();
};

export function createOptionalAuthenticateMiddleware(
  userLookup?: UserStatusLookup,
  secret: string = env.JWT_ACCESS_SECRET,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      return next();
    }
    try {
      const token = header.slice('Bearer '.length).trim();
      const claims = verifyAccessToken(token, secret);
      if (userLookup) {
        const status = await userLookup.findUserStatusById(claims.sub);
        if (status !== 'ACTIVE' && status !== 'APPROVED') return next();
      }
      req.user = {
        id: claims.sub,
        email: claims.email,
        username: claims.username,
        role: claims.role,
      };
    } catch {
      // Optional auth ignores malformed/expired tokens cleanly
    }
    return next();
  };
}
