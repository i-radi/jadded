"use client";

import { createContext, type ReactNode } from "react";
import { DEFAULT_LANG, type WebLang } from "@/lib/i18n/lang";

export const LanguageContext = createContext<WebLang>(DEFAULT_LANG);

/** Carries the server-rendered language to client components. */
export function LanguageProvider({
  lang,
  children,
}: {
  lang: WebLang;
  children: ReactNode;
}) {
  return (
    <LanguageContext.Provider value={lang}>{children}</LanguageContext.Provider>
  );
}
