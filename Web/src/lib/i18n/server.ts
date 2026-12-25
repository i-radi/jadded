import type { Metadata } from "next";
import { lang as rootLang } from "next/root-params";
import { createTranslator, type WebTranslationKey } from "@/lib/i18n";
import { parseLang, type WebLang } from "@/lib/i18n/lang";

/** Server Components only: the language of the `app/[lang]` segment. */
export async function getPageLang(): Promise<WebLang> {
  return parseLang(await rootLang());
}

export async function getTranslator() {
  return createTranslator(await getPageLang());
}

/** `generateMetadata` for pages whose only metadata is a localised title. */
export function titleMetadata(
  key: WebTranslationKey
): () => Promise<Metadata> {
  return async () => ({ title: (await getTranslator())(key) });
}
