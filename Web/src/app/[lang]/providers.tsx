"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Toaster } from "sonner";
import { TrackingConsent } from "@/components/shared/tracking-consent";
import { LanguageSync, TermsGate } from "@/features/auth";
import { dirFor, type WebLang } from "@/lib/i18n/lang";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { makeQueryClient } from "@/lib/query/query-client";
import { useUiStore } from "@/stores/ui-store";

// The literal NODE_ENV check lets the bundler drop the devtools chunk from production builds.
const ReactQueryDevtools =
  // eslint-disable-next-line no-restricted-properties
  process.env.NODE_ENV !== "production"
    ? dynamic(
        () =>
          import("@tanstack/react-query-devtools").then(
            (module) => module.ReactQueryDevtools
          ),
        { ssr: false }
      )
    : null;

export function Providers({
  lang,
  children,
}: {
  lang: WebLang;
  children: ReactNode;
}) {
  const [queryClient] = useState(() => makeQueryClient());
  const dir = dirFor(lang);
  const theme = useUiStore((state) => state.theme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return (
    <LanguageProvider lang={lang}>
      <QueryClientProvider client={queryClient}>
        <NuqsAdapter>{children}</NuqsAdapter>
        <LanguageSync />
        {/* usePathname needs a boundary on routes with params. */}
        <Suspense fallback={null}>
          <TermsGate />
        </Suspense>
        <Suspense fallback={null}>
          <TrackingConsent />
        </Suspense>
        <Toaster
          theme={theme}
          position={dir === "rtl" ? "top-left" : "top-right"}
          richColors
          closeButton
        />
        {ReactQueryDevtools && <ReactQueryDevtools initialIsOpen={false} />}
      </QueryClientProvider>
    </LanguageProvider>
  );
}
