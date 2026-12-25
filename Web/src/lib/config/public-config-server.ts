import { connection } from "next/server";
import { env } from "@/config/env";
import {
  FALLBACK_PUBLIC_CONFIG,
  normalizePublicConfig,
  type PublicConfig,
} from "@/lib/config/public-config";
import { getPageLang } from "@/lib/i18n/server";

/** Server Component variant of `fetchPublicConfig` (calls the API directly). */
export async function getServerPublicConfig(): Promise<PublicConfig> {
  // Request-time only; kept outside `try` so prerendering can bail out.
  await connection();
  if (env.NEXT_PUBLIC_DEMO_MODE) return FALLBACK_PUBLIC_CONFIG;

  try {
    const response = await fetch(
      `${env.API_BASE_URL.replace(/\/$/, "")}/config/public`,
      {
        headers: {
          Accept: "application/json",
          "Accept-Language": await getPageLang(),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
      }
    );
    if (!response.ok) return FALLBACK_PUBLIC_CONFIG;

    const payload = (await response.json()) as { data?: unknown } | null;
    return normalizePublicConfig(payload?.data ?? payload);
  } catch {
    return FALLBACK_PUBLIC_CONFIG;
  }
}
