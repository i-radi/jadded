import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

export const env = createEnv({
  /**
   * Server-only environment variables (never bundled into client code).
   * Equivalent to ASP.NET Core IOptions<T> with ValidateOnStart().
   */
  server: {
    API_BASE_URL: z.string().url().default("http://localhost:5000/api"),
    AUTH_LOGIN_PATH: z.string().min(1).default("/auth/login"),
    AUTH_REGISTER_PATH: z.string().min(1).default("/auth/register"),
    AUTH_REFRESH_PATH: z.string().min(1).default("/auth/refresh"),
    AUTH_ME_PATH: z.string().min(1).default("/auth/me"),
    AUTH_COOKIE_SECURE: booleanString,
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
  },

  /**
   * Public environment variables exposed to the browser (must start with NEXT_PUBLIC_).
   */
  client: {
    NEXT_PUBLIC_APP_NAME: z.string().min(1).default("Storefront Boilerplate"),
    NEXT_PUBLIC_APP_ENV: z
      .enum(["development", "staging", "production"])
      .default("development"),
    NEXT_PUBLIC_DEMO_MODE: booleanString,
  },

  /**
   * Explicit destructuring required by Next.js static bundling.
   */
  runtimeEnv: {
    API_BASE_URL: process.env.API_BASE_URL,
    AUTH_LOGIN_PATH: process.env.AUTH_LOGIN_PATH,
    AUTH_REGISTER_PATH: process.env.AUTH_REGISTER_PATH,
    AUTH_REFRESH_PATH: process.env.AUTH_REFRESH_PATH,
    AUTH_ME_PATH: process.env.AUTH_ME_PATH,
    AUTH_COOKIE_SECURE: process.env.AUTH_COOKIE_SECURE,
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE,
  },

  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
