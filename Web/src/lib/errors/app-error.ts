export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "SERVER_ERROR"
  | "UNKNOWN_ERROR";

export type FieldErrors = Record<string, string[]>;

export interface AppErrorOptions {
  message: string;
  code: ErrorCode;
  apiCode?: string;
  status?: number;
  retryAfterSeconds?: number;
  traceId?: string;
  fieldErrors?: FieldErrors;
  cause?: unknown;
}

/**
 * Normalized application error used across API clients, TanStack Query,
 * form handlers, and React Error Boundaries.
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly apiCode?: string;
  public readonly status: number;
  public readonly retryAfterSeconds?: number;
  public readonly traceId?: string;
  public readonly fieldErrors?: FieldErrors;

  constructor(options: AppErrorOptions) {
    super(options.message, { cause: options.cause });
    this.name = "AppError";
    this.code = options.code;
    this.apiCode = options.apiCode;
    this.status = options.status ?? 500;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.traceId = options.traceId;
    this.fieldErrors = options.fieldErrors;
  }

  get isValidationError(): boolean {
    return this.code === "VALIDATION_ERROR" && !!this.fieldErrors;
  }

  get isAuthError(): boolean {
    return this.code === "UNAUTHORIZED" || this.code === "FORBIDDEN";
  }

  get isRetryable(): boolean {
    return (
      this.code === "NETWORK_ERROR" ||
      this.code === "TIMEOUT" ||
      this.status >= 500
    );
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function mapStatusToErrorCode(
  status: number,
  hasFieldErrors = false
): ErrorCode {
  if (hasFieldErrors || status === 422) return "VALIDATION_ERROR";
  switch (status) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 429:
      return "RATE_LIMITED";
    default:
      return status >= 500 ? "SERVER_ERROR" : "UNKNOWN_ERROR";
  }
}
