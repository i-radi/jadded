import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist_Mono, IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import { DirectionToggle } from "@/components/shared/direction-toggle";
import { EnvironmentBadge } from "@/components/shared/environment-badge";
import { SiteFooter } from "@/components/shared/site-footer";
import { SiteHeaderBrand } from "@/components/shared/site-header-brand";
import { SiteHeaderNav } from "@/components/shared/site-header-nav";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { brandConfig } from "@/config/brand";
import { AuthNavActions } from "@/features/auth";
import { GeoLocationSelector } from "@/features/geo";
import { MobileHeaderActions } from "@/app/mobile-menu";
import { Providers } from "@/app/providers";
import "./globals.css";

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

export const metadata: Metadata = {
  title: {
    default: `${brandConfig.arabicName} | ${brandConfig.name}`,
    template: `%s | ${brandConfig.arabicName}`,
  },
  description: brandConfig.description,
};

/** `cover` makes `env(safe-area-inset-*)` non-zero on notched phones. */
export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body
        className={`${interSans.variable} ${geistMono.variable} ${ibmPlexArabic.variable} flex min-h-screen flex-col font-sans`}
      >
        <Providers>
          <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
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
