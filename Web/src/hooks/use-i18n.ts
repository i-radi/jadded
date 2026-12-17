"use client";

import { useCallback } from "react";
import { createTranslator, type WebLang } from "@/lib/i18n";
import { useUiStore } from "@/stores/ui-store";

export function useI18n() {
  const dir = useUiStore((state) => state.dir);
  const lang: WebLang = dir === "rtl" ? "ar" : "en";
  const isRTL = dir === "rtl";

  const t = useCallback(
    (key: Parameters<ReturnType<typeof createTranslator>>[0]) =>
      createTranslator(lang)(key),
    [lang]
  );

  return { lang, isRTL, dir, t };
}
