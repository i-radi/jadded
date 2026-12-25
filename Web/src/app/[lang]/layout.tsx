import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist_Mono, IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import { notFound } from "next/navigation";
import { lang as rootLang } from "next/root-params";
import { DirectionToggle } from "@/components/shared/direction-toggle";
import { EnvironmentBadge } from "@/components/shared/environment-badge";
import { SiteFooter } from "@/components/shared/site-footer";
import { SiteHeaderBrand } from "@/components/shared/site-header-brand";
import { SiteHeaderNav } from "@/components/shared/site-header-nav";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { brandConfig } from "@/config/brand";
import { env } from "@/config/env";
import { DEFAULT_OG_IMAGE } from "@/lib/seo/metadata";
import { AuthNavActions } from "@/features/auth";
import { GeoLocationSelector } from "@/features/geo";
import { createTranslator } from "@/lib/i18n";
import { LANGS, dirFor, isWebLang } from "@/lib/i18n/lang";
import { getPageLang } from "@/lib/i18n/server";
import { MobileHeaderActions } from "@/app/[lang]/mobile-menu";
import { Providers } from "@/app/[lang]/providers";
import "../globals.css";

const interSans = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-arabic",
  subsets: ["arabic", "latin"],
});

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getPageLang();
  const t = createTranslator(lang);
  const siteName = t("brand.arabicName");
  const title =
    lang === "ar"
      ? `${siteName} | ${brandConfig.name}`
      : `${brandConfig.name} | ${siteName}`;
  return {
    ...(env.SITE_URL ? { metadataBase: new URL(env.SITE_URL) } : {}),
    twitter: { card: "summary_large_image", images: [DEFAULT_OG_IMAGE] },
    title: { default: title, template: `%s | ${siteName}` },
    description: t("brand.description"),
    openGraph: {
      title,
      description: t("brand.description"),
      siteName,
      locale: lang === "ar" ? "ar_EG" : "en_GB",
      type: "website",
      images: [{ url: DEFAULT_OG_IMAGE }],
    },
  };
}

/** `cover` makes `env(safe-area-inset-*)` non-zero on notched phones. */
export const viewport: Viewport = {
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Only reachable for paths the proxy does not rewrite (files that do not exist).
  const lang = await rootLang();
  if (!isWebLang(lang)) notFound();

  return (
    <html lang={lang} dir={dirFor(lang)} suppressHydrationWarning>
      <body
        className={`${interSans.variable} ${geistMono.variable} ${ibmPlexArabic.variable} flex min-h-screen flex-col font-sans`}
      >
        <Providers lang={lang}>
          <header className="group/header sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
            <div className="container mx-auto flex h-16 items-center justify-between gap-2 px-4 lg:gap-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <SiteHeaderBrand />
                <span className="hidden lg:inline-flex">
                  <EnvironmentBadge />
                </span>
                <SiteHeaderNav />
              </div>

              <div className="hidden items-center gap-2 lg:flex">
                <GeoLocationSelector />
                <ThemeToggle />
                <DirectionToggle />
                <AuthNavActions />
              </div>

              <Suspense fallback={null}>
                <MobileHeaderActions />
              </Suspense>
            </div>
          </header>

          <main className="flex-1">{children}</main>

          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
