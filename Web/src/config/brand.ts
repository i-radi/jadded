import { env } from "@/config/env";

/**
 * Centralized Visual Identity & Brand Configuration.
 * Edit this file alongside `src/app/globals.css` (color & radius tokens)
 * to rebrand the entire application for a new business or client.
 */
export const brandConfig = {
  name: env.NEXT_PUBLIC_APP_NAME,
  defaultCurrency: "EGP",
  logo: {
    /** Set to a path in /public (e.g. "/logo.svg") to replace the default icon badge */
    imageUrl: "/logo.svg" as string | null,
    alt: env.NEXT_PUBLIC_APP_NAME,
  },
} as const;
