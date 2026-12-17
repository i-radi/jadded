import type { Metadata } from "next";
import Link from "next/link";
import { Cairo, Geist, Geist_Mono } from "next/font/google";
import { ShoppingBag } from "lucide-react";
import { DirectionToggle } from "@/components/shared/direction-toggle";
import { EnvironmentBadge } from "@/components/shared/environment-badge";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { brandConfig } from "@/config/brand";
import { AuthNavActions } from "@/features/auth";
import { Providers } from "@/app/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const cairoArabic = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
});

export const metadata: Metadata = {
  title: {
    default: brandConfig.name,
    template: `%s | ${brandConfig.name}`,
  },
  description: brandConfig.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${cairoArabic.variable} flex min-h-screen flex-col font-sans`}
      >
        <Providers>
          <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
            <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4">
              <div className="flex items-center gap-2.5">
                <Link
                  href="/"
                  className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-foreground"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    {brandConfig.logo.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={brandConfig.logo.imageUrl}
                        alt={brandConfig.logo.alt}
                        className="size-5 object-contain"
                      />
                    ) : (
                      <ShoppingBag className="size-4" />
                    )}
                  </span>
                  <span>{brandConfig.name}</span>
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
