import type { Metadata } from "next";
import { createTranslator } from "@/lib/i18n";
import type { WebLang } from "@/lib/i18n/lang";

export const DEFAULT_OG_IMAGE = "/og-default.png";

/**
 * Canonical, Open Graph and Twitter tags of a public page. A page that sets
 * `openGraph` replaces the layout's whole object, so everything is set here.
 * Relative URLs resolve against `metadataBase` (`SITE_URL`).
 */
export function pageMetadata(input: {
  title: string;
  description: string;
  path: string;
  lang: WebLang;
  image?: string;
  /** Leave the layout's default `<title>` (home page). */
  keepDefaultTitle?: boolean;
  noindex?: boolean;
}): Metadata {
  const { title, description, path, lang } = input;
  const image = input.image ?? DEFAULT_OG_IMAGE;
  return {
    ...(input.keepDefaultTitle ? {} : { title }),
    description,
    alternates: { canonical: path },
    ...(input.noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      type: "website",
      url: path,
      title,
      description,
      siteName: createTranslator(lang)("brand.arabicName"),
      locale: lang === "ar" ? "ar_EG" : "en_GB",
      images: [{ url: image }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
