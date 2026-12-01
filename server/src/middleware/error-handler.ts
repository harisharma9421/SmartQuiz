import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ErrorCodes, type ApiFailureResponse } from '../shared/index.js';
import { logger } from '../config/logger.js';
import { AppError } from '../lib/errors.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, ErrorCodes.NOT_FOUND, `Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  const requestId = req.requestId;

  if (err instanceof AppError) {
    const body: ApiFailureResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        requestId,
      },
    };
    return res.status(err.statusCode).json(body);
  }

  if (err instanceof ZodError) {
    const body: ApiFailureResponse = {
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Validation failed',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        requestId,
      },
    };
    return res.status(400).json(body);
  }

  // Handle Prisma unique / not-found error codes cleanly without leaking SQL
  const prismaErr = err as { code?: string; meta?: { target?: string[] } };
  if (prismaErr?.code === 'P2002') {
    const body: ApiFailureResponse = {
      success: false,
      error: {
        code: ErrorCodes.CONFLICT,
        message: 'A record with this unique value already exists',
        requestId,
      },
    };
    return res.status(409).json(body);
  }

  if (prismaErr?.code === 'P2025') {
    const body: ApiFailureResponse = {
      success: false,
      error: {
        code: ErrorCodes.NOT_FOUND,
        message: 'Requested record was not found',
        requestId,
      },
    };
    return res.status(404).json(body);
  }

  logger.error({ err, requestId, path: req.originalUrl }, 'Unhandled API error');

  const body: ApiFailureResponse = {
    success: false,
    error: {
      code: ErrorCodes.INTERNAL_ERROR,
      message: 'An unexpected internal error occurred',
      requestId,
    },
  };
  return res.status(500).json(body);
}
