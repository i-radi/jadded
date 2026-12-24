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
}
