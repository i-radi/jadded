/**
 * The only module allowed to call `toLocale*` / `Intl` (R56, guard tested):
 * Western digits in both languages and Cairo time, which also keeps server and
 * browser output identical.
 */
import type { WebLang } from "@/lib/i18n/lang";

const LOCALES: Record<WebLang, string> = {
  ar: "ar-EG-u-nu-latn",
  en: "en-GB",
};
const TIME_ZONE = "Africa/Cairo";

type DateInput = string | number | Date;

function toDate(value: DateInput): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatNumber(
  value: number,
  lang: WebLang,
  options?: Intl.NumberFormatOptions
): string {
  return new Intl.NumberFormat(LOCALES[lang], options).format(value);
}

/** Empty string for a missing or unreadable date. */
export function formatDate(
  value: DateInput,
  lang: WebLang,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = toDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat(LOCALES[lang], {
    ...options,
    timeZone: TIME_ZONE,
  }).format(date);
}

export function formatDateTime(value: DateInput, lang: WebLang): string {
  return formatDate(value, lang, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
