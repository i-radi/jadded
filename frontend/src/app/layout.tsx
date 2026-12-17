import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { ShoppingBag } from "lucide-react";
import { DirectionToggle } from "@/components/shared/direction-toggle";
import { env } from "@/config/env";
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

export const metadata: Metadata = {
  title: {
    default: env.NEXT_PUBLIC_APP_NAME,
    template: `%s | ${env.NEXT_PUBLIC_APP_NAME}`,
  },
  description:
    "Enterprise Next.js frontend boilerplate with Bulletproof React architecture, Tailwind CSS v4, shadcn/ui, RTL support, and ASP.NET Core BFF integration.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} flex min-h-screen flex-col font-sans`}
      >
        <Providers>
          <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
            <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4">
              <Link
                href="/"
                className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-foreground"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <ShoppingBag className="size-4" />
                </span>
                <span>{env.NEXT_PUBLIC_APP_NAME}</span>
              </Link>

              <div className="flex items-center gap-2">
                <DirectionToggle />
                <AuthNavActions />
              </div>
            </div>
          </header>

          <main className="flex-1">{children}</main>

          <footer className="border-t border-border bg-muted/30 py-6">
            <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:flex-row">
              <p>{env.NEXT_PUBLIC_APP_NAME} — Reusable Enterprise Boilerplate</p>
              <p>Next.js App Router · Tailwind CSS v4 · shadcn/ui · RTL Ready</p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
