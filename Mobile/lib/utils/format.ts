import type { Language } from '@/lib/i18n/language'

/** Hermes may ignore the `nu-latn` extension, so Arabic-Indic digits are replaced as well. */
export function toWesternDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
}

/** A date as seen in Egypt, with 0-9 digits in both languages. */
export function formatShortDate(iso: string, lang: Language = 'en'): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const text = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Africa/Cairo',
  }).format(date)
  return toWesternDigits(text)
}

export function formatMoney(amount: number, currency = 'USD', decimals = 2): string {
  return `${currency} ${amount.toFixed(decimals)}`
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}
