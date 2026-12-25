import { ar } from "@/lib/i18n/ar";
import { en, type WebTranslationKey } from "@/lib/i18n/en";
import type { WebLang } from "@/lib/i18n/lang";

export type TranslateFn = (key: WebTranslationKey) => string;

export function getDictionary(lang: WebLang): Record<WebTranslationKey, string> {
  return lang === "ar" ? ar : en;
}

export function createTranslator(lang: WebLang): TranslateFn {
  const dict = getDictionary(lang);
  return (key: WebTranslationKey) => dict[key] ?? en[key] ?? key;
}

export { ar, en, type WebTranslationKey, type WebLang };
