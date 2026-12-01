import { ErrorCodes, type ApiErrorDetail, type ErrorCode } from '../shared/index.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: ApiErrorDetail[];

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const Errors = {
  validation: (message: string, details?: ApiErrorDetail[]) =>
    new AppError(400, ErrorCodes.VALIDATION_ERROR, message, details),
  unauthorized: (message = 'Authentication required') =>
    new AppError(401, ErrorCodes.UNAUTHORIZED, message),
  forbidden: (message = 'You do not have permission to perform this action') =>
    new AppError(403, ErrorCodes.FORBIDDEN, message),
  accountSuspended: () =>
    new AppError(403, ErrorCodes.ACCOUNT_SUSPENDED, 'Your account has been suspended'),
  notFound: (message = 'Resource not found') =>
    new AppError(404, ErrorCodes.NOT_FOUND, message),
  conflict: (message: string, code: ErrorCode = ErrorCodes.CONFLICT, details?: ApiErrorDetail[]) =>
    new AppError(409, code, message, details),
  rateLimited: (message = 'Too many requests, please try again later') =>
    new AppError(429, ErrorCodes.RATE_LIMITED, message),
};
