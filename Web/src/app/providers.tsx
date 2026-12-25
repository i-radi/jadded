"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Toaster } from "sonner";
import { TrackingConsent } from "@/components/shared/tracking-consent";
import { LanguageSync } from "@/features/auth";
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

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => makeQueryClient());
  const dir = useUiStore((state) => state.dir);
  const theme = useUiStore((state) => state.theme);

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = dir === "rtl" ? "ar" : "en";
  }, [dir]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>{children}</NuqsAdapter>
      <LanguageSync />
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
  );
}
