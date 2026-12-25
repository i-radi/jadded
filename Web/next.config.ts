import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { assertBuildConfig } from "./src/config/build-guard";
import { STATIC_SECURITY_HEADERS } from "./src/config/security-headers";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The CSP depends on runtime env, so `src/proxy.ts` sets it.
  async headers() {
    return [{ source: "/(.*)", headers: STATIC_SECURITY_HEADERS }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  // Runs after Next has loaded the .env files, so those values are checked too.
  if (phase === PHASE_PRODUCTION_BUILD) {
    assertBuildConfig(process.env);
  }

  // Source map upload only; without the token the config is left as it is.
  const authToken = process.env.SENTRY_AUTH_TOKEN?.trim();
  if (!authToken) return nextConfig;

  const release = process.env.NEXT_PUBLIC_SENTRY_RELEASE?.trim();
  return withSentryConfig(nextConfig, {
    authToken,
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    ...(release ? { release: { name: release } } : {}),
    sourcemaps: { delete: true },
    silent: !process.env.CI,
    telemetry: false,
  });
}
