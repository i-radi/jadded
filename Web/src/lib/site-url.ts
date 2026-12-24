import "server-only";
import { headers } from "next/headers";
import { env } from "@/config/env";

/**
 * Public origin of the Web app (no trailing slash), used for absolute
 * OpenGraph / canonical URLs. Prefers SITE_URL; otherwise falls
 * back to the forwarded host of the current request.
 */
export async function getSiteOrigin(): Promise<string> {
  if (env.SITE_URL) {
    return env.SITE_URL.replace(/\/+$/, "");
  }

  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    requestHeaders.get("host") ||
    "localhost:3000";
  const forwardedProto = requestHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = forwardedProto || (isLocal ? "http" : "https");
  return `${proto}://${host}`;
}
