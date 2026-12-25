import { connection } from "next/server";
import {
  getCachedLandingIndex,
  getCachedSitemapListings,
} from "@/features/listings/api/seo-server";
import { LEGAL_PAGES } from "@/content/legal";
import { landingPath } from "@/lib/seo/landing-paths";
import {
  buildUrlSet,
  sitemapUnavailable,
  xmlResponse,
  type SitemapEntry,
} from "@/lib/seo/sitemap";
import { getSiteOrigin } from "@/lib/site-url";

/** `/`, the legal pages and every landing page that has something on it. */
async function pageEntries(): Promise<SitemapEntry[]> {
  const index = await getCachedLandingIndex();
  const landing = [
    ...index.categories.map((c) => ({ category: c.slug, item: c })),
    ...index.districts.map((d) => ({ district: d.slug, item: d })),
    ...index.combos.map((c) => ({
      category: c.categorySlug,
      district: c.districtSlug,
      item: c,
    })),
  ];
  return [
    { path: "/" },
    ...LEGAL_PAGES.map((slug) => ({ path: `/${slug}` })),
    ...landing
      .filter(({ item }) => item.count > 0)
      .map(({ item, ...slugs }) => ({
        path: landingPath(slugs),
        lastModified: item.lastModified,
      })),
  ];
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> }
): Promise<Response> {
  await connection();
  const { file } = await context.params;
  const listings = /^listings-([1-9]\d{0,4})\.xml$/.exec(file);
  if (file !== "pages.xml" && !listings) {
    return new Response("Not found", { status: 404 });
  }

  try {
    let entries: SitemapEntry[];
    if (listings) {
      const page = Number(listings[1]);
      const result = await getCachedSitemapListings(page);
      if (result.items.length === 0 && page > 1) {
        return new Response("Not found", { status: 404 });
      }
      entries = result.items.map((item) => ({
        path: `/listings/${item.id}`,
        lastModified: item.updatedAt,
      }));
    } else {
      entries = await pageEntries();
    }
    return xmlResponse(buildUrlSet(await getSiteOrigin(), entries));
  } catch {
    return sitemapUnavailable();
  }
}
