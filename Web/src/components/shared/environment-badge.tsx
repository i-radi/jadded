import { Badge, type BadgeProps } from "@/components/ui/badge";
import { env } from "@/config/env";

const ENV_BADGE_MAP: Record<
  Exclude<typeof env.NEXT_PUBLIC_APP_ENV, "production">,
  { label: string; variant: BadgeProps["variant"] }
> = {
  development: { label: "DEV", variant: "secondary" },
  qa: { label: "QA", variant: "info" },
  sit: { label: "SIT", variant: "info" },
  staging: { label: "STAGING", variant: "warning" },
  uat: { label: "UAT", variant: "warning" },
};

/**
 * Displays the active non-production environment badge in the header.
 * Automatically hidden in production.
 */
export function EnvironmentBadge() {
  const currentEnv = env.NEXT_PUBLIC_APP_ENV;
  if (currentEnv === "production") {
    return null;
  }

  const config = ENV_BADGE_MAP[currentEnv];
  return (
    <Badge
      variant={config.variant}
      className="px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase"
    >
      {config.label}
    </Badge>
  );
}
