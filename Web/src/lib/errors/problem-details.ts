import {
  AppError,
  type FieldErrors,
  mapStatusToErrorCode,
} from "@/lib/errors/app-error";

/**
 * RFC 7807 ProblemDetails / ASP.NET Core HttpValidationProblemDetails shape.
 */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  traceId?: string;
  errors?: Record<string, string[] | string>;
  message?: string;
}

interface JaddedApiErrorEnvelope {
  success?: boolean;
  requestId?: string;
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, string[] | string>;
    fieldCodes?: Record<string, string[]>;
  };
}

/**
 * Converts ASP.NET Core PascalCase property paths (e.g. "Email", "Address.ZipCode")
 * into camelCase ("email", "address.zipCode") to match React Hook Form field names.
 */
export function normalizeFieldKey(key: string): string {
  return key
    .split(".")
    .map((segment) =>
      segment.length > 0
        ? segment.charAt(0).toLowerCase() + segment.slice(1)
        : segment
    )
    .join(".");
}

export function normalizeFieldErrors(
  rawErrors?: Record<string, string[] | string>
): FieldErrors | undefined {
  if (!rawErrors || typeof rawErrors !== "object") return undefined;

  const entries = Object.entries(rawErrors);
  if (entries.length === 0) return undefined;

  const normalized: FieldErrors = {};
  for (const [key, value] of entries) {
    const fieldKey = normalizeFieldKey(key);
    normalized[fieldKey] = Array.isArray(value) ? value : [String(value)];
  }
  return normalized;
}

export interface ParseProblemDetailsOptions {
  retryAfterSeconds?: number;
}

/**
 * Parses an HTTP error payload (Jadded `{ success: false, error }` envelope
 * or RFC 7807 ProblemDetails fallback) into a typed AppError.
 */
export function parseProblemDetails(
  status: number,
  payload: unknown,
  fallbackMessage = "An unexpected error occurred. Please try again.",
  options?: ParseProblemDetailsOptions
): AppError {
  const retryAfterSeconds = options?.retryAfterSeconds;

  if (payload && typeof payload === "object") {
    const envelope = payload as JaddedApiErrorEnvelope;
    if (envelope.success === false && envelope.error) {
      const fieldErrors = normalizeFieldErrors(envelope.error.details);
      const hasFieldErrors =
        !!fieldErrors && Object.keys(fieldErrors).length > 0;
      const apiCode =
        typeof envelope.error.code === "string" &&
        envelope.error.code.trim().length > 0
          ? envelope.error.code.trim()
          : undefined;

      return new AppError({
        message: envelope.error.message || fallbackMessage,
        code: mapStatusToErrorCode(status, hasFieldErrors),
        apiCode,
        status,
        retryAfterSeconds,
        traceId: envelope.requestId,
        fieldErrors,
      });
    }

    const problem = payload as ProblemDetails;
    const fieldErrors = normalizeFieldErrors(problem.errors);
    const hasFieldErrors = !!fieldErrors && Object.keys(fieldErrors).length > 0;
    const resolvedStatus =
      typeof problem.status === "number" ? problem.status : status;

    const message =
      problem.detail ||
      problem.title ||
      problem.message ||
      fallbackMessage;

    return new AppError({
      message,
      code: mapStatusToErrorCode(resolvedStatus, hasFieldErrors),
      status: resolvedStatus,
      retryAfterSeconds,
      traceId: problem.traceId,
      fieldErrors,
    });
  }

  return new AppError({
    message:
      typeof payload === "string" && payload.trim()
        ? payload
        : fallbackMessage,
    code: mapStatusToErrorCode(status),
    status,
    retryAfterSeconds,
  });
}
