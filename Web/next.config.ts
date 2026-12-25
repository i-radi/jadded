import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { assertBuildConfig } from "./src/config/build-guard";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
  return nextConfig;
}
