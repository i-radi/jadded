import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

/**
 * Validated runtime environment configuration.
 * Equivalent to ASP.NET Core IOptions<T> with ValidateOnStart().
 *
 * Multi-Environment Strategy (Build Once, Deploy Anywhere):
 * Because browser requests flow through Next.js BFF routes (/api/proxy/* and /api/auth/*),
 * `API_BASE_URL` is resolved at server runtime rather than baked into the client bundle.
 * The same build artifact/Docker image can be promoted across Dev -> QA -> Staging -> UAT -> Production
 * simply by changing runtime environment variables.
 */
export const env = createEnv({
  /**
   * Server-only environment variables (never bundled into client code).
   */
  server: {
    API_BASE_URL: z.string().url().default("http://localhost:5000/api"),
    API_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
    AUTH_LOGIN_PATH: z.string().min(1).default("/auth/login"),
    AUTH_REGISTER_PATH: z.string().min(1).default("/auth/register"),
    AUTH_OAUTH_GOOGLE_PATH: z.string().min(1).default("/auth/oauth/google"),
    AUTH_EMAIL_OTP_VERIFY_PATH: z
      .string()
      .min(1)
      .default("/auth/email-otp/verify"),
    AUTH_EMAIL_OTP_RESEND_PATH: z
      .string()
      .min(1)
      .default("/auth/email-otp/resend"),
    AUTH_LOGOUT_PATH: z.string().min(1).default("/auth/logout"),
    AUTH_REFRESH_PATH: z.string().min(1).default("/auth/refresh"),
    AUTH_ME_PATH: z.string().min(1).default("/auth/me"),
    AUTH_COOKIE_SECURE: booleanString,
    /**
     * Public origin of this Web app (e.g. https://jadded.eg). Used for absolute
     * OpenGraph / canonical URLs on shared listing links. Optional: when unset
     * the origin is derived from the request's forwarded host. Read at runtime.
     */
    SITE_URL: z.string().url().optional(),
    /** Public media hosts (R2) allowed in the CSP, space or comma separated. */
    MEDIA_PUBLIC_ORIGINS: z.string().optional(),
    /** Private bucket host(s) the signed video URLs point to (STORY-038). */
    MEDIA_PRIVATE_ORIGINS: z.string().optional(),
    /** Server-side Sentry DSN (STORY-062). Unset: server reporting is off. */
    SENTRY_DSN: z.string().optional(),
    /** Shared with the API so it trusts the forwarded client IP. Unset = off. */
    BFF_CLIENT_IP_SECRET: z.string().min(1).optional(),
    /** Position of the client IP in `x-forwarded-for`, counted from the right. */
    CLIENT_IP_XFF_HOPS: z.coerce.number().int().positive().default(1),
    // `.well-known` files for universal / app links; unset = 404.
    APPLE_TEAM_ID: z.string().optional(),
    IOS_BUNDLE_ID: z.string().optional(),
    ANDROID_PACKAGE_NAME: z.string().optional(),
    /** Comma-separated SHA-256 signing certificate fingerprints. */
    ANDROID_CERT_SHA256: z.string().optional(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
  },

  /**
   * Public environment variables exposed to the browser (must start with NEXT_PUBLIC_).
   */
  client: {
    NEXT_PUBLIC_APP_NAME: z.string().min(1).default("Jadded"),
    NEXT_PUBLIC_APP_ENV: z
      .enum(["development", "qa", "sit", "staging", "uat", "production"])
      .default("development"),
    NEXT_PUBLIC_DEMO_MODE: booleanString,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    NEXT_PUBLIC_SENTRY_DSN: z.string().optional(),
    /** Git SHA of the build, set by CD. */
    NEXT_PUBLIC_SENTRY_RELEASE: z.string().optional(),
    // Tracking (STORY-053). A tool with no ID never loads.
    NEXT_PUBLIC_GA_MEASUREMENT_ID: z.string().min(1).optional(),
    NEXT_PUBLIC_META_PIXEL_ID: z.string().min(1).optional(),
    NEXT_PUBLIC_CLARITY_PROJECT_ID: z.string().min(1).optional(),
    // Support contacts shown on the legal pages (STORY-058). Unset: hidden.
    NEXT_PUBLIC_SUPPORT_EMAIL: z.string().optional(),
    NEXT_PUBLIC_SUPPORT_WHATSAPP: z.string().optional(),
  },

  /**
   * Explicit destructuring required by Next.js static bundling.
   */
  runtimeEnv: {
    API_BASE_URL: process.env.API_BASE_URL,
    API_TIMEOUT_MS: process.env.API_TIMEOUT_MS,
    AUTH_LOGIN_PATH: process.env.AUTH_LOGIN_PATH,
    AUTH_REGISTER_PATH: process.env.AUTH_REGISTER_PATH,
    AUTH_OAUTH_GOOGLE_PATH: process.env.AUTH_OAUTH_GOOGLE_PATH,
    AUTH_EMAIL_OTP_VERIFY_PATH: process.env.AUTH_EMAIL_OTP_VERIFY_PATH,
    AUTH_EMAIL_OTP_RESEND_PATH: process.env.AUTH_EMAIL_OTP_RESEND_PATH,
    AUTH_LOGOUT_PATH: process.env.AUTH_LOGOUT_PATH,
    AUTH_REFRESH_PATH: process.env.AUTH_REFRESH_PATH,
    AUTH_ME_PATH: process.env.AUTH_ME_PATH,
    AUTH_COOKIE_SECURE: process.env.AUTH_COOKIE_SECURE,
    SITE_URL: process.env.SITE_URL?.trim() || undefined,
    MEDIA_PUBLIC_ORIGINS: process.env.MEDIA_PUBLIC_ORIGINS?.trim() || undefined,
    MEDIA_PRIVATE_ORIGINS:
      process.env.MEDIA_PRIVATE_ORIGINS?.trim() || undefined,
    SENTRY_DSN: process.env.SENTRY_DSN?.trim() || undefined,
    BFF_CLIENT_IP_SECRET:
      process.env.BFF_CLIENT_IP_SECRET?.trim() || undefined,
    CLIENT_IP_XFF_HOPS: process.env.CLIENT_IP_XFF_HOPS,
    NEXT_PUBLIC_SENTRY_DSN:
      process.env.NEXT_PUBLIC_SENTRY_DSN?.trim() || undefined,
    NEXT_PUBLIC_SENTRY_RELEASE:
      process.env.NEXT_PUBLIC_SENTRY_RELEASE?.trim() || undefined,
    APPLE_TEAM_ID: process.env.APPLE_TEAM_ID?.trim() || undefined,
    IOS_BUNDLE_ID: process.env.IOS_BUNDLE_ID?.trim() || undefined,
    ANDROID_PACKAGE_NAME: process.env.ANDROID_PACKAGE_NAME?.trim() || undefined,
    ANDROID_CERT_SHA256: process.env.ANDROID_CERT_SHA256?.trim() || undefined,
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID:
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || undefined,
    NEXT_PUBLIC_GA_MEASUREMENT_ID:
      process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || undefined,
    NEXT_PUBLIC_META_PIXEL_ID:
      process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || undefined,
    NEXT_PUBLIC_CLARITY_PROJECT_ID:
      process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID?.trim() || undefined,
    NEXT_PUBLIC_SUPPORT_EMAIL:
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || undefined,
    NEXT_PUBLIC_SUPPORT_WHATSAPP:
      process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.trim() || undefined,
  },

  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
