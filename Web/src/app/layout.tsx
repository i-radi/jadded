import type { Metadata } from "next";
import Link from "next/link";
import { Geist_Mono, IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import { ShoppingBag } from "lucide-react";
import { DirectionToggle } from "@/components/shared/direction-toggle";
import { EnvironmentBadge } from "@/components/shared/environment-badge";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { brandConfig } from "@/config/brand";
import { AuthNavActions } from "@/features/auth";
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
          <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
            <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4">
              <div className="flex items-center gap-2.5">
                <Link
                  href="/"
                  className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-foreground"
                >
                  <span className="flex size-9 items-center justify-center rounded-lg border border-border bg-card">
                    {brandConfig.logo.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={brandConfig.logo.imageUrl}
                        alt={brandConfig.logo.alt}
                        className="size-7 object-contain"
                      />
                    ) : (
                      <ShoppingBag className="size-4 text-primary" />
                    )}
                  </span>
                  <span>
                    {brandConfig.arabicName}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {brandConfig.name}
                    </span>
                  </span>
                </Link>
                <EnvironmentBadge />
              </div>

              <div className="flex items-center gap-2">
                <ThemeToggle />
                <DirectionToggle />
                <AuthNavActions />
              </div>
            </div>
          </header>

          <main className="flex-1">{children}</main>

          <footer className="border-t border-border bg-muted/30 py-6">
            <div className="container mx-auto flex flex-col items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row">
              <p>
                {brandConfig.name} — {brandConfig.tagline}
              </p>
              <nav
                aria-label="Footer navigation"
                className="flex items-center gap-4"
              >
                {brandConfig.footerLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
