import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Architecture & engineering guardrails (NetArchTest equivalent for frontend)
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/config/env.ts", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message:
            "Do not read process.env directly. Import validated variables from '@/config/env'.",
        },
      ],
    },
  },
  // Shared layers must never import from features or app
  {
    files: [
      "src/components/**/*.{ts,tsx}",
      "src/hooks/**/*.{ts,tsx}",
      "src/lib/**/*.{ts,tsx}",
      "src/stores/**/*.{ts,tsx}",
      "src/config/**/*.{ts,tsx}",
      "src/types/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/features/*", "@/app/*"],
              message:
                "Shared layers (components, lib, stores, config, types) must not import from features or app (unidirectional architecture).",
            },
          ],
        },
      ],
    },
  },
  // Features must never import from app
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/app/*"],
              message:
                "Features must not import from src/app. Keep dependencies unidirectional.",
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    ".cloudrun-bundle/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "src/types/api.generated.ts",
  ]),
]);

export default eslintConfig;
