export const SITEMAP_PAGE_SIZE = 5000;

export interface SitemapEntry {
  path: string;
  lastModified?: string | null;
}

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function entryXml(tag: string, origin: string, entry: SitemapEntry): string {
  const date = entry.lastModified ? new Date(entry.lastModified) : null;
  const lastmod =
    date && !Number.isNaN(date.getTime())
      ? `<lastmod>${date.toISOString()}</lastmod>`
      : "";
  return `<${tag}><loc>${escapeXml(origin + entry.path)}</loc>${lastmod}</${tag}>`;
}

const document = (root: string, body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</${root}>\n`;

export function buildUrlSet(origin: string, entries: SitemapEntry[]): string {
  return document(
    "urlset",
    entries.map((entry) => entryXml("url", origin, entry)).join("")
  );
}

export function buildSitemapIndex(origin: string, listingCount: number): string {
  const pages = Math.ceil(listingCount / SITEMAP_PAGE_SIZE);
  const paths = [
    "/sitemaps/pages.xml",
    ...Array.from(
      { length: pages },
      (_, i) => `/sitemaps/listings-${i + 1}.xml`
    ),
  ];
  return document(
    "sitemapindex",
    paths.map((path) => entryXml("sitemap", origin, { path })).join("")
  );
}

export function xmlResponse(xml: string): Response {
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

/** API down: tell crawlers to come back, never hand them an empty sitemap. */
export function sitemapUnavailable(): Response {
  return new Response("Sitemap temporarily unavailable", {
    status: 503,
    headers: { "Retry-After": "600", "Cache-Control": "no-store" },
  });
}
