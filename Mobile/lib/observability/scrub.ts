/**
 * Removes personal data from everything sent to error reporting: request bodies, cookies,
 * query strings, credential headers, and emails / Egyptian phones / tokens in any text.
 */

const FILTERED = '[Filtered]'

// ASCII, Arabic-Indic and Persian digits.
const DIGIT = '[0-9\\u0660-\\u0669\\u06F0-\\u06F9]'
const ZERO = '[0\\u0660\\u06F0]'
const ONE = '[1\\u0661\\u06F1]'
const TWO = '[2\\u0662\\u06F2]'
const OPERATOR = '[0125\\u0660\\u0661\\u0662\\u0665\\u06F0\\u06F1\\u06F2\\u06F5]'

const PHONE = new RegExp(
  `(^|[^0-9A-Za-z])(?:(?:\\+|00)?${TWO}${ZERO}[ -]?)?${ZERO}?${ONE}${OPERATOR}(?:[ -]?${DIGIT}){8}(?![0-9A-Za-z])`,
  'g',
)

const RULES: Array<[RegExp, string]> = [
  // Database unique-violation details quote the offending value.
  [/(Key \([^)]*\)=\()[^)]*\)/g, `$1${FILTERED})`],
  // Query strings and fragments of any URL.
  [/(\b[a-z][a-z0-9+.-]*:\/\/[^\s"'?#]*)[?#][^\s"']*/gi, '$1'],
  [/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, FILTERED],
  [/\bBearer\s+[\w.~+/=-]+/gi, `Bearer ${FILTERED}`],
  [/ExponentPushToken\[[^\]]*\]/g, FILTERED],
  [/((?:token|code|password)=)[^&\s"',;)]+/gi, `$1${FILTERED}`],
  [/((?:token|code|password)"\s*:\s*")[^"]*/gi, `$1${FILTERED}`],
  [/[^\s@"'<>()=,;:/]+@[^\s@"'<>()/]+\.[A-Za-z\u0600-\u06FF]{2,}/g, FILTERED],
  [PHONE, `$1${FILTERED}`],
]

export function scrubText(value: string): string {
  return RULES.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), value)
}

/** Removed entirely: bodies, cookies and query strings. */
const DROPPED_KEYS = new Set([
  'body',
  'request_body',
  'cookies',
  'cookie',
  'query_string',
  'query',
  'http.query',
  'http.fragment',
])
const SECRET_KEY = /authorization|cookie|password|secret|token$|x-client-ip|x-hub-signature/i
/** Identifiers that cannot hold personal data and must survive untouched. */
const VERBATIM_KEYS = new Set(['event_id', 'trace_id', 'span_id', 'debug_meta', 'sdk', 'release', 'dist'])

function walk(value: unknown, depth: number): unknown {
  if (typeof value === 'string') return scrubText(value)
  if (value === null || typeof value !== 'object') return value
  if (depth > 12) return FILTERED
  if (Array.isArray(value)) return value.map((item) => walk(item, depth + 1))
  const out: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    if (DROPPED_KEYS.has(key.toLowerCase())) continue
    if (VERBATIM_KEYS.has(key)) out[key] = item
    else if (SECRET_KEY.test(key)) out[key] = FILTERED
    else out[key] = walk(item, depth + 1)
  }
  return out
}

export function scrubBreadcrumb<T extends object>(breadcrumb: T): T {
  return walk(breadcrumb, 0) as T
}

export function scrubEvent<T extends object>(event: T): T {
  const clean = walk(event, 0) as T & { request?: Record<string, unknown>; user?: { id?: unknown } }
  // A request's `data` is its body.
  if (clean.request) delete clean.request.data
  if (clean.user) clean.user = clean.user.id === undefined ? {} : { id: clean.user.id }
  return clean
}

/** Offline and expected refusals are not faults: they only burn the error quota. */
export function isExpectedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const { name, code, message } = error as { name?: string; code?: string; message?: string }
  if (name === 'AbortError') return true
  if (name === 'ApiRequestError') return code !== 'INTERNAL_ERROR'
  return message === 'Network request failed'
}
