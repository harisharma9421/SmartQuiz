export const ErrorCodes = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  ATTEMPT_EXPIRED: 'ATTEMPT_EXPIRED',
  DUPLICATE_SUBMISSION: 'DUPLICATE_SUBMISSION',
  SESSION_LOCKED: 'SESSION_LOCKED',
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export interface ApiErrorDetail {
  path?: string;
  message: string;
}

export interface ApiErrorPayload {
  code: ErrorCode;
  message: string;
  details?: ApiErrorDetail[];
  requestId?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiFailureResponse {
  success: false;
  error: ApiErrorPayload;
}
