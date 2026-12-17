import { env } from "@/config/env";

/**
 * Centralized Visual Identity & Brand Configuration.
 * Edit this file alongside `src/app/globals.css` (color & radius tokens)
 * to rebrand the entire application for a new business or client.
 */
export const brandConfig = {
  name: env.NEXT_PUBLIC_APP_NAME,
  tagline: "Reusable Enterprise Application Boilerplate",
  description:
    "Enterprise Next.js frontend boilerplate with Bulletproof React architecture, Tailwind CSS v4, shadcn/ui, RTL support, generic DataTable, and ASP.NET Core BFF integration.",
  defaultCurrency: "USD",
  defaultLocale: "en-US",
  logo: {
    /** Set to a path in /public (e.g. "/logo.svg") to replace the default icon badge */
    imageUrl: null as string | null,
    alt: env.NEXT_PUBLIC_APP_NAME,
  },
  footerLinks: [
    { label: "Catalog", href: "/" },
    { label: "Sign In", href: "/login" },
    { label: "Register", href: "/register" },
  ],
} as const;
