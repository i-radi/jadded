import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { env } from "@/config/env";
import { clientIpHeaders } from "@/lib/api/client-ip";
import { createHttpClient } from "@/lib/api/http-client";
import { isAppError } from "@/lib/errors/app-error";
import { getAccessToken, getRefreshToken } from "@/lib/auth/session";
import { getPageLang } from "@/lib/i18n/server";
import { discoveryDemo } from "@/features/listings/api/discovery-demo";
import type { PublicListingDetail } from "@/features/listings/types";

export type PublicListingServerResult =
  | { status: "ok"; listing: PublicListingDetail }
  | { status: "not-found" }
  | { status: "unavailable" }
  /** Signed in, but only the browser can renew the session. */
  | { status: "needs-session" };

/**
 * Server-side read of the public detail endpoint (`GET /api/listings/{id}`).
 *
 * Wrapped in React `cache()` so `generateMetadata` (OpenGraph tags) and the
 * page body share ONE upstream call per request — the endpoint increments
 * `view_count`, so it must not be called twice for a single page open.
 * The caller's access token is forwarded when present so `isFavorite` /
 * `isOwner` are correct and the seller's own views are not counted.
 */
export const getPublicListingForRequest = cache(
  async (id: string): Promise<PublicListingServerResult> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const demo = discoveryDemo.getDetail(id);
      return demo ? { status: "ok", listing: demo } : { status: "not-found" };
    }

    try {
      const token = await getAccessToken();
      // A server component cannot store a refreshed session, and asking as a
      // guest would ignore the viewer's blocks. Leave the read to the client,
      // which goes through the BFF proxy and refreshes first.
      if (!token && (await getRefreshToken())) {
        return { status: "needs-session" };
      }
      const forwarded = clientIpHeaders(await headers());
      const client = createHttpClient(env.API_BASE_URL);
      const listing = await client.get<PublicListingDetail>(
        `/listings/${encodeURIComponent(id)}`,
        {
          cache: "no-store",
          timeoutMs: env.API_TIMEOUT_MS,
          headers: {
            ...forwarded,
            "Accept-Language": await getPageLang(),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );
      return { status: "ok", listing };
    } catch (error) {
      // 404 LISTING_NOT_FOUND (also what the `{id:guid}` route constraint returns).
      if (isAppError(error) && (error.status === 404)) {
        return { status: "not-found" };
      }
      return { status: "unavailable" };
    }
  }
);
