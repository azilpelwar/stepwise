/**
 * Error catalogue. Every error response has the spec's flat shape (FR-57, D-003):
 *   { "error": "<snake_code>", "message": "<human text>" }
 */
export const ErrorCode = {
  validation: 'validation_error',
  notFound: 'not_found',
  methodNotAllowed: 'method_not_allowed',
  rateLimited: 'rate_limited',
  starting: 'starting',
  internal: 'internal',
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

export interface ErrorBody {
  error: string;
  message: string;
}

/** Thrown by services and routes; the global error handler turns it into `{ error, message }` with `status`. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = (message = 'Not found') => new AppError(404, ErrorCode.notFound, message);
