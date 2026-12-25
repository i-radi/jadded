import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";

/** `GET /api/config/public` (anonymous). */
export interface PublicConfig {
  paidPlansEnabled: boolean;
  individualsOnlyDefault: boolean;
  freeLimitIndividual: number;
  freeLimitMerchant: number;
  freeDurationDays: number;
  videoMaxSeconds: number;
  videoMaxMb: number;
  /** The terms version the API currently requires; `null` when unknown. */
  termsVersion: string | null;
}

/** A missing or failed response means "paid plans disabled". */
export const FALLBACK_PUBLIC_CONFIG: PublicConfig = {
  paidPlansEnabled: false,
  individualsOnlyDefault: false,
  freeLimitIndividual: 5,
  freeLimitMerchant: 3,
  freeDurationDays: 30,
  videoMaxSeconds: 30,
  videoMaxMb: 25,
  termsVersion: null,
};

export const publicConfigQueryKey = ["public-config"] as const;

/** Only a literal `true` switches a flag on. */
export function normalizePublicConfig(raw: unknown): PublicConfig {
  const value = (
    raw && typeof raw === "object" ? raw : {}
  ) as Partial<PublicConfig>;
  const numberOr = (input: unknown, fallback: number) =>
    typeof input === "number" && Number.isFinite(input) ? input : fallback;

  return {
    paidPlansEnabled: value.paidPlansEnabled === true,
    individualsOnlyDefault: value.individualsOnlyDefault === true,
    freeLimitIndividual: numberOr(
      value.freeLimitIndividual,
      FALLBACK_PUBLIC_CONFIG.freeLimitIndividual
    ),
    freeLimitMerchant: numberOr(
      value.freeLimitMerchant,
      FALLBACK_PUBLIC_CONFIG.freeLimitMerchant
    ),
    freeDurationDays: numberOr(
      value.freeDurationDays,
      FALLBACK_PUBLIC_CONFIG.freeDurationDays
    ),
    videoMaxSeconds: numberOr(
      value.videoMaxSeconds,
      FALLBACK_PUBLIC_CONFIG.videoMaxSeconds
    ),
    videoMaxMb: numberOr(value.videoMaxMb, FALLBACK_PUBLIC_CONFIG.videoMaxMb),
    termsVersion:
      typeof value.termsVersion === "string" && value.termsVersion
        ? value.termsVersion
        : null,
  };
}

export async function fetchPublicConfig(): Promise<PublicConfig> {
  if (env.NEXT_PUBLIC_DEMO_MODE) return FALLBACK_PUBLIC_CONFIG;
  return normalizePublicConfig(await apiClient.get<unknown>("/config/public"));
}
