import { env } from "@/config/env";

/** Public tracking IDs. Demo mode never tracks, whatever is configured. */
export function getTrackingIds() {
  if (env.NEXT_PUBLIC_DEMO_MODE) return {};
  return {
    ga: env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
    pixel: env.NEXT_PUBLIC_META_PIXEL_ID,
    clarity: env.NEXT_PUBLIC_CLARITY_PROJECT_ID,
  };
}

export function isTrackingConfigured(): boolean {
  return Object.values(getTrackingIds()).some(Boolean);
}

/** No script, page view or event on these routes. */
export function isPrivatePath(pathname: string): boolean {
  return ["/admin", "/account"].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}
