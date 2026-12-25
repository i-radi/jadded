import { connection } from "next/server";
import { env } from "@/config/env";

/** iOS universal links for `/listings/{id}` (R38). `404` until configured. */
export async function GET() {
  // Read the variables per request; never prerender them at build time.
  await connection();
  const teamId = env.APPLE_TEAM_ID?.trim();
  const bundleId = env.IOS_BUNDLE_ID?.trim();
  if (!teamId || !bundleId) return new Response(null, { status: 404 });

  const appId = `${teamId}.${bundleId}`;
  return Response.json({
    applinks: {
      apps: [],
      details: [
        {
          appIDs: [appId],
          components: [{ "/": "/listings/*" }],
          appID: appId,
          paths: ["/listings/*"],
        },
      ],
    },
  });
}
