/** Shared by `/c/{category}`, `/a/{district}` and `/c/{category}/a/{district}`. */
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { LandingListings, PublicListingGridSkeleton } from "@/features/listings";
import {
  getCachedLandingIndex,
  getViewerFeed,
  resolveLanding,
} from "@/features/listings/api/seo-server";
import type {
  LandingIndex,
  LandingResolution,
} from "@/features/listings/types/seo";
import { getSessionUser } from "@/lib/auth/session";
import { createTranslator } from "@/lib/i18n";
import type { WebLang } from "@/lib/i18n/lang";
import { formatNumber } from "@/lib/i18n/format";
import { getPageLang } from "@/lib/i18n/server";
import { landingPath, type LandingSlugs } from "@/lib/seo/landing-paths";
import { pageMetadata } from "@/lib/seo/metadata";

const PAGE_SIZE = 24;

export interface LandingProps {
  params: Promise<{ category?: string; district?: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}

async function load({ params, searchParams }: LandingProps) {
  const raw = await params;
  const slugs: LandingSlugs = {
    category: raw.category && decodeURIComponent(raw.category),
    district: raw.district && decodeURIComponent(raw.district),
  };
  const pageParam = Number((await searchParams).page);
  const page = Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1;
  return { slugs, page, resolved: await resolveLanding(slugs) };
}

function copy(resolved: LandingResolution, slugs: LandingSlugs, lang: WebLang) {
  const t = createTranslator(lang);
  const name = (ar?: string | null, en?: string | null) =>
    (lang === "ar" ? ar : en) ?? "";
  const category = name(resolved.categoryNameAr, resolved.categoryNameEn);
  const area = name(resolved.districtNameAr, resolved.districtNameEn);
  const fill = (text: string) =>
    text
      .replace("{category}", category)
      .replace("{area}", area)
      .replace("{count}", formatNumber(resolved.count, lang));
  const kind = slugs.category
    ? slugs.district
      ? "Combo"
      : "Category"
    : "Area";
  return {
    heading: fill(t(`seo.h1${kind}`)),
    intro: fill(t(resolved.count > 0 ? "seo.intro" : "seo.introEmpty")),
  };
}

export async function landingMetadata(props: LandingProps): Promise<Metadata> {
  const { slugs, page, resolved } = await load(props);
  if (!resolved) return { robots: { index: false, follow: false } };

  const lang = await getPageLang();
  const { heading, intro } = copy(resolved, slugs, lang);
  return pageMetadata({
    title: heading,
    description: intro,
    path: `${landingPath(slugs)}${page > 1 ? `?page=${page}` : ""}`,
    lang,
    noindex: resolved.count === 0,
  });
}

function relatedLinks(
  index: LandingIndex,
  slugs: LandingSlugs,
  lang: WebLang
): { href: string; label: string }[] {
  const label = (item: { nameAr: string; nameEn: string }) =>
    lang === "ar" ? item.nameAr : item.nameEn;
  const category = (slug: string) => index.categories.find((c) => c.slug === slug);
  const district = (slug: string) => index.districts.find((d) => d.slug === slug);
  const links: { href: string; label: string }[] = [];
  const add = (to: LandingSlugs, ...parts: (LandingIndex["districts"][number] | undefined)[]) => {
    if (parts.every((part) => part && part.count > 0)) {
      links.push({
        href: landingPath(to),
        label: parts.map((part) => label(part!)).join(" · "),
      });
    }
  };

  if (slugs.category && slugs.district) {
    add({ category: slugs.category }, category(slugs.category));
    add({ district: slugs.district }, district(slugs.district));
  }
  for (const combo of index.combos) {
    if (combo.count === 0) continue;
    const sameCategory = combo.categorySlug === slugs.category;
    const sameDistrict = combo.districtSlug === slugs.district;
    if (sameCategory === sameDistrict) continue;
    const to = { category: combo.categorySlug, district: combo.districtSlug };
    add(to, category(to.category), district(to.district));
  }
  for (const other of index.categories) {
    if (other.slug !== slugs.category) {
      add({ category: other.slug }, other);
    }
  }
  return links.slice(0, 24);
}

async function LandingContent(props: LandingProps) {
  const { slugs, page, resolved } = await load(props);
  // The proxy already answered these with a real 404 / 308; this covers
  // client-side navigation and a rename between the two reads.
  if (!resolved) notFound();
  const canonical = {
    category: slugs.category && (resolved.canonicalCategorySlug || slugs.category),
    district: slugs.district && (resolved.canonicalDistrictSlug || slugs.district),
  };
  if (landingPath(canonical) !== landingPath(slugs)) {
    permanentRedirect(landingPath(canonical));
  }

  const lang = await getPageLang();
  const t = createTranslator(lang);
  const { heading, intro } = copy(resolved, slugs, lang);
  const query = {
    categoryId: slugs.category ? (resolved.categoryId ?? undefined) : undefined,
    districtId: slugs.district ? (resolved.districtId ?? undefined) : undefined,
    radiusKm: slugs.district ? (0 as const) : undefined,
    page,
    pageSize: PAGE_SIZE,
  };
  const [user, feed, index] = await Promise.all([
    getSessionUser(),
    getViewerFeed(query, lang),
    getCachedLandingIndex().catch(() => null),
  ]);
  const links = index ? relatedLinks(index, slugs, lang) : [];

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight break-words">
          {heading}
        </h1>
        <p className="text-sm text-muted-foreground">{intro}</p>
      </div>

      <LandingListings
        query={query}
        initialData={feed}
        isAuthenticated={Boolean(user)}
        basePath={landingPath(slugs)}
      />

      {links.length > 0 ? (
        <nav aria-label={t("seo.related")} className="space-y-2 text-start">
          <h2 className="text-lg font-semibold">{t("seo.related")}</h2>
          <ul className="flex flex-wrap gap-2">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm hover:bg-muted"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}

export function LandingPage(props: LandingProps) {
  return (
    <div className="container mx-auto px-4 py-10">
      <Suspense fallback={<PublicListingGridSkeleton />}>
        <LandingContent {...props} />
      </Suspense>
    </div>
  );
}
