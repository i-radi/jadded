/**
 * The visitor's language (R53). The `jadded_lang` cookie is the source of truth:
 * `proxy.ts` turns it into the internal `app/[lang]` segment, so the server
 * renders `lang` and `dir`. Importable from the proxy, so keep it dependency free.
 */
export const LANGS = ["ar", "en"] as const;
export type WebLang = (typeof LANGS)[number];

export const DEFAULT_LANG: WebLang = "ar";
export const LANG_COOKIE = "jadded_lang";
export const LANG_PARAM = "lang";
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isWebLang(value: unknown): value is WebLang {
  return value === "ar" || value === "en";
}

export function parseLang(value: unknown): WebLang {
  return isWebLang(value) ? value : DEFAULT_LANG;
}

export function dirFor(lang: WebLang): "rtl" | "ltr" {
  return lang === "ar" ? "rtl" : "ltr";
}

/** Browser only: the stored choice, if any. */
export function readLangCookie(): WebLang | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)jadded_lang=([^;]*)/);
  return isWebLang(match?.[1]) ? match[1] : null;
}

export function writeLangCookie(lang: WebLang): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LANG_COOKIE}=${lang}; Path=/; Max-Age=${LANG_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}

/** Browser only: the language of the page on screen (server rendered). */
export function getDocumentLang(): WebLang {
  if (typeof document === "undefined") return DEFAULT_LANG;
  return parseLang(document.documentElement.lang);
}

export const pageActions = {
  reload: () => window.location.reload(),
  replace: (url: string) => window.location.replace(url),
};

/**
 * Stores the language and loads the page again, so nothing prefetched in the old
 * language survives. A `?lang=` in the address would undo the choice, so drop it.
 */
export function switchLanguage(lang: WebLang): void {
  writeLangCookie(lang);
  const url = new URL(window.location.href);
  if (url.searchParams.has(LANG_PARAM)) {
    url.searchParams.delete(LANG_PARAM);
    pageActions.replace(url.toString());
  } else {
    pageActions.reload();
  }
}
