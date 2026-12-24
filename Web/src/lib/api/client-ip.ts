import "server-only";
import { env } from "@/config/env";

/**
 * Headers that tell the API the visitor's real address (R34). Built only from
 * `x-forwarded-for`, so a browser's own `X-Client-IP*` headers never get through.
 * The entry is counted from the right: everything left of our own proxies is
 * written by the caller and cannot be trusted.
 */
export function clientIpHeaders(incoming: Headers): Record<string, string> {
  const secret = env.BFF_CLIENT_IP_SECRET;
  if (!secret) return {};

  const hops = Number(env.CLIENT_IP_XFF_HOPS) || 1;
  const entries = (incoming.get("x-forwarded-for") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const ip = entries[entries.length - hops];
  if (!ip) return {};

  return { "X-Client-IP": ip, "X-Client-IP-Secret": secret };
}
