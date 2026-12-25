import { connection } from "next/server";
import { getCachedSitemapListings } from "@/features/listings/api/seo-server";
import {
  buildSitemapIndex,
  sitemapUnavailable,
  xmlResponse,
} from "@/lib/seo/sitemap";
import { getSiteOrigin } from "@/lib/site-url";

export async function GET(): Promise<Response> {
  // Never at build time: the API is not there.
  await connection();
  try {
    const { totalCount } = await getCachedSitemapListings(1);
    return xmlResponse(buildSitemapIndex(await getSiteOrigin(), totalCount));
  } catch {
    return sitemapUnavailable();
  }
}
