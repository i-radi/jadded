"use client";

import { useEffect } from "react";
import { createTranslator } from "@/lib/i18n";
import { dirFor, parseLang, readLangCookie } from "@/lib/i18n/lang";
import { reportError } from "@/lib/observability/client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  // Replaces the root layout, so the language comes straight from the cookie.
  const lang = parseLang(readLangCookie());
  const t = createTranslator(lang);

  return (
    <html lang={lang} dir={dirFor(lang)}>
      <body className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center shadow-sm">
          <h1 className="text-xl font-semibold">{t("error.globalTitle")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("error.globalBody")}
          </p>
          {error.digest ? (
            <p className="mt-3 font-mono text-xs text-muted-foreground">
              {t("error.reference")}: <span dir="ltr">{error.digest}</span>
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => reset()}
            className="mt-6 inline-flex h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            {t("error.reload")}
          </button>
        </div>
      </body>
    </html>
  );
}
