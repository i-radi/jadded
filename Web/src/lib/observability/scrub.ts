/**
 * Removes personal data and credentials from everything sent to the error
 * reporting service (STORY-062). Pure functions, shared by browser and server.
 */
import type { Breadcrumb, ErrorEvent, EventHint } from "@sentry/nextjs";

const FILTERED = "[redacted]";
const MAX_DEPTH = 8;

// ASCII, Arabic-Indic and extended Arabic-Indic digits.
const DIGIT = "[0-9٠-٩۰-۹]";
const ZERO = "[0٠۰]";
const ONE = "[1١۱]";
const TWO = "[2٢۲]";
const OPERATOR = "[0125٠١٢٥۰۱۲۵]";
const SEPARATOR = "[ \\-]?";
const EGYPTIAN_PHONE = new RegExp(
  `(?<![A-Za-z0-9٠-٩۰-۹])` +
    // +20 / 0020 / 20 followed by 1x, or the local 01x form
    `(?:(?:\\+|${ZERO}${ZERO})?${TWO}${ZERO}${SEPARATOR}|${ZERO})` +
    `${ONE}${SEPARATOR}${OPERATOR}(?:${SEPARATOR}${DIGIT}){8}` +
    `(?![A-Za-z0-9٠-٩۰-۹])`,
  "g"
);

const REPLACEMENTS: [RegExp, string][] = [
  // Query strings of URLs and app paths are dropped entirely.
  [/((?:https?:\/\/|\/)[^\s?#"'<>]*)[?#][^\s"'<>]*/g, "$1"],
  [/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[jwt]"],
  [/\bBearer\s+[\w.~+/=-]+/g, `Bearer ${FILTERED}`],
  [/((?:token|code|password)=)[^&\s"',;)}\]]+/gi, `$1${FILTERED}`],
  [/("[\w-]*(?:token|password)"\s*:\s*)"[^"]*"/gi, `$1"${FILTERED}"`],
  // PostgreSQL unique/foreign key details repeat the stored value.
  [/(Key \(.*?\)=\().*\)/g, `$1${FILTERED})`],
  [/[\p{L}\p{N}._%+-]+(?:@|%40)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu, "[email]"],
  [EGYPTIAN_PHONE, "[phone]"],
];

export function scrubText(value: string): string {
  return REPLACEMENTS.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    value
  );
}

const DROPPED_HEADERS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-jobs-secret",
  "x-client-ip",
  "x-client-ip-secret",
  "x-hub-signature-256",
  // Visitor IP addresses
  "x-forwarded-for",
  "x-real-ip",
  "forwarded",
]);

const SECRET_KEY = /password|token|secret|authorization|cookie/i;
const DROPPED_KEYS = /^(body|request_body|response_body|headers|query|query_string|http\.query)$/i;

/** Copies a value, cleaning every string and removing sensitive keys. */
function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (typeof value !== "object" || value === null) return value;
  // Also ends cycles.
  if (depth >= MAX_DEPTH) return FILTERED;
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, depth + 1));
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !DROPPED_KEYS.test(key))
      .map(([key, item]) => [
        key,
        SECRET_KEY.test(key) ? FILTERED : scrubValue(item, depth + 1),
      ])
  );
}

function scrubRecord<T extends object>(value: T): T {
  return scrubValue(value) as T;
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  return {
    ...breadcrumb,
    message: breadcrumb.message && scrubText(breadcrumb.message),
    data: breadcrumb.data && scrubRecord(breadcrumb.data),
  };
}

function scrubRequest(
  request: NonNullable<ErrorEvent["request"]>
): NonNullable<ErrorEvent["request"]> {
  const headers = Object.entries(request.headers ?? {})
    .filter(([name]) => !DROPPED_HEADERS.has(name.toLowerCase()))
    .map(([name, value]) => [name, scrubText(String(value))]);

  return {
    method: request.method,
    url: request.url && scrubText(request.url.split(/[?#]/)[0] ?? ""),
    headers: Object.fromEntries(headers),
  };
}

/** Expected failures are not errors: network trouble and 4xx answers. */
function isExpectedError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, status } = error as { code?: unknown; status?: unknown };
  return (
    code === "NETWORK_ERROR" ||
    (typeof status === "number" && status >= 400 && status < 500)
  );
}

export function scrubEvent(
  event: ErrorEvent,
  hint?: EventHint
): ErrorEvent | null {
  if (isExpectedError(hint?.originalException)) return null;

  const scrubbed: ErrorEvent = { ...event };
  delete scrubbed.server_name;

  if (event.user) {
    scrubbed.user = event.user.id ? { id: event.user.id } : {};
  }
  if (event.request) scrubbed.request = scrubRequest(event.request);
  if (event.message) scrubbed.message = scrubText(event.message);
  if (event.logentry) scrubbed.logentry = scrubRecord(event.logentry);
  if (event.transaction) scrubbed.transaction = scrubText(event.transaction);
  if (event.breadcrumbs) {
    scrubbed.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
  }
  if (event.extra) scrubbed.extra = scrubRecord(event.extra);
  if (event.tags) scrubbed.tags = scrubRecord(event.tags);
  if (event.contexts) scrubbed.contexts = scrubRecord(event.contexts);
  if (event.exception?.values) {
    scrubbed.exception = {
      values: event.exception.values.map((exception) => ({
        ...exception,
        value: exception.value && scrubText(exception.value),
        stacktrace: exception.stacktrace && {
          ...exception.stacktrace,
          // Local variables can hold anything.
          frames: exception.stacktrace.frames?.map((frame) => {
            const copy = { ...frame };
            delete copy.vars;
            return copy;
          }),
        },
      })),
    };
  }

  return scrubbed;
}
