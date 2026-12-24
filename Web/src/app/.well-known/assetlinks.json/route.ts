import { connection } from "next/server";
import { env } from "@/config/env";

/** Android app links (R38). `404` until configured. */
export async function GET() {
  // Read the variables per request; never prerender them at build time.
  await connection();
  const packageName = env.ANDROID_PACKAGE_NAME?.trim();
  const fingerprints = (env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!packageName || fingerprints.length === 0) {
    return new Response(null, { status: 404 });
  }

  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: packageName,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ]);
}
