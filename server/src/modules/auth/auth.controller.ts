import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { Errors } from '../../lib/errors.js';
import type { AuthService, RequestMeta } from './auth.service.js';

export const REFRESH_COOKIE_NAME = 'qp_refresh';

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

function getRequestMeta(req: Request): RequestMeta {
  return {
    userAgent: req.get('user-agent')?.slice(0, 255),
    ipAddress: req.ip?.slice(0, 64),
  };
}

export function createAuthController(authService: AuthService) {
  return {
    register: asyncHandler(async (req, res) => {
      const result = (await authService.register(req.body, getRequestMeta(req))) as Awaited<
        ReturnType<typeof authService.register>
      > & { pendingApproval?: boolean; message?: string };

      if (result.pendingApproval) {
        return sendSuccess(
          res,
          {
            pendingApproval: true,
            message: result.message,
            user: result.user,
          },
          201,
        );
      }

      setRefreshCookie(res, result.rawRefreshToken);
      return sendSuccess(
        res,
        {
          accessToken: result.accessToken,
          refreshToken: result.rawRefreshToken,
          user: result.user,
        },
        201,
      );
    }),

    login: asyncHandler(async (req, res) => {
      const result = await authService.login(req.body, getRequestMeta(req));
      setRefreshCookie(res, result.rawRefreshToken);
      return sendSuccess(res, {
        accessToken: result.accessToken,
        refreshToken: result.rawRefreshToken,
        user: result.user,
      });
    }),

    refresh: asyncHandler(async (req, res) => {
      const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const bodyToken = (req.body as { refreshToken?: string } | undefined)?.refreshToken;
      const result = await authService.refresh(bodyToken ?? cookieToken, getRequestMeta(req));
      setRefreshCookie(res, result.rawRefreshToken);
      return sendSuccess(res, {
        accessToken: result.accessToken,
        refreshToken: result.rawRefreshToken,
        user: result.user,
      });
    }),

    logout: asyncHandler(async (req, res) => {
      const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const bodyToken = (req.body as { refreshToken?: string } | undefined)?.refreshToken;
      await authService.logout(bodyToken ?? cookieToken);
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
      return sendSuccess(res, { loggedOut: true });
    }),

    forgotPassword: asyncHandler(async (req, res) => {
      const result = await authService.requestPasswordReset(req.body.email);
      return sendSuccess(res, {
        message: 'If an account matches that email, password reset instructions have been issued.',
        ...(result.debugToken ? { debugToken: result.debugToken } : {}),
      });
    }),

    resetPassword: asyncHandler(async (req, res) => {
      await authService.resetPassword(req.body.token, req.body.newPassword);
      return sendSuccess(res, { reset: true });
    }),

    me: asyncHandler(async (req, res) => {
      if (!req.user) throw Errors.unauthorized();
      const user = await authService.getMe(req.user.id);
      return sendSuccess(res, user);
    }),
  };
}
