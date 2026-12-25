import type { MetadataRoute } from "next";

export const PRIVATE_PATHS = [
  "/admin",
  "/api",
  "/account",
  "/my-listings",
  "/favorites",
  "/sell",
  "/complete-profile",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/subscription",
];

export function buildRobots(input: {
  isProduction: boolean;
  origin: string;
  /** Listing photos are served through the BFF (local storage provider). */
  localMedia: boolean;
}): MetadataRoute.Robots {
  if (!input.isProduction) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: input.localMedia ? ["/", "/api/proxy/listings/media"] : "/",
      disallow: PRIVATE_PATHS,
    },
    sitemap: `${input.origin}/sitemap.xml`,
  };
}
