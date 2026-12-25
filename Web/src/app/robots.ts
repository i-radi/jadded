import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { env } from "@/config/env";
import { buildRobots } from "@/lib/seo/robots";
import { getSiteOrigin } from "@/lib/site-url";

export default async function robots(): Promise<MetadataRoute.Robots> {
  // SITE_URL and the media host are read at run time.
  await connection();
  return buildRobots({
    isProduction: env.NEXT_PUBLIC_APP_ENV === "production",
    origin: await getSiteOrigin(),
    localMedia: !env.MEDIA_PUBLIC_ORIGINS,
  });
}
