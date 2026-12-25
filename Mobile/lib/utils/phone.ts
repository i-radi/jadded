export const EGYPTIAN_MOBILE_REGEX = /^(\+20|0)?1[0125]\d{8}$/

/** `010…`, `10…` and `+2010…` are the same number. */
export function normalizeEgyptianPhone(phone: string): string {
  return phone.trim().replace(/^(\+20|0)/, '')
}

/** Keeps a phone number left-to-right inside an Arabic sentence, so `+` stays in front. */
export function isolateLtr(value: string): string {
  return `\u2066${value}\u2069`
}
