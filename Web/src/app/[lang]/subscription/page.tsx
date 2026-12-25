import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SubscriptionView } from "@/features/subscriptions";
import { getSessionUser } from "@/lib/auth/session";
import { getServerPublicConfig } from "@/lib/config/public-config-server";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("page.subscription");

async function SubscriptionGuard() {
  if (!(await getServerPublicConfig()).paidPlansEnabled) {
    redirect("/");
  }

  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/subscription");
  }

  return <SubscriptionView />;
}

export default function SubscriptionPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <SubscriptionGuard />
      </Suspense>
    </div>
  );
}
