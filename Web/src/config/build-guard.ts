/**
 * Checks run by `next.config.ts` during `next build`. NEXT_PUBLIC_* values are
 * inlined into the bundle, so a bad combination cannot be fixed after the build.
 */
export function assertBuildConfig(
  variables: Record<string, string | undefined>
): void {
  if (
    variables.NEXT_PUBLIC_APP_ENV === "production" &&
    variables.NEXT_PUBLIC_DEMO_MODE === "true"
  ) {
    throw new Error(
      "Demo mode is not allowed in production: NEXT_PUBLIC_DEMO_MODE=true while NEXT_PUBLIC_APP_ENV=production. Set NEXT_PUBLIC_DEMO_MODE=false and build again."
    );
  }

  // Canonical and Open Graph URLs of prerendered pages are baked in.
  if (
    variables.NEXT_PUBLIC_APP_ENV === "production" &&
    !variables.SITE_URL?.trim()
  ) {
    console.warn("SITE_URL is not set: canonical URLs will be wrong.");
  }

  // Not fatal: the pages hide an unset channel, but the stores expect one.
  if (variables.NEXT_PUBLIC_APP_ENV === "production") {
    const missing = [
      "NEXT_PUBLIC_SUPPORT_EMAIL",
      "NEXT_PUBLIC_SUPPORT_WHATSAPP",
    ].filter((name) => !variables[name]?.trim());
    if (missing.length > 0) {
      console.warn(`Support contact not set: ${missing.join(", ")}.`);
    }
  }
}
