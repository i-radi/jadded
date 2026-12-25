"use client";

import { useCallback, useContext } from "react";
import { createTranslator, type WebLang } from "@/lib/i18n";
import { dirFor } from "@/lib/i18n/lang";
import { LanguageContext } from "@/lib/i18n/language-context";

export function useI18n() {
  const lang: WebLang = useContext(LanguageContext);
  const dir = dirFor(lang);
  const isRTL = dir === "rtl";

  const t = useCallback(
    (key: Parameters<ReturnType<typeof createTranslator>>[0]) =>
      createTranslator(lang)(key),
    [lang]
  );

  return { lang, isRTL, dir, t };
}
