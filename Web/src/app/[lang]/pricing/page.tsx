import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PricingView } from "@/features/subscriptions";
import { getSessionUser } from "@/lib/auth/session";
import { getServerPublicConfig } from "@/lib/config/public-config-server";
import { getTranslator } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("page.pricing"), description: t("page.pricingBody") };
}

async function PricingContent() {
  if (!(await getServerPublicConfig()).paidPlansEnabled) {
    redirect("/");
  }

  const user = await getSessionUser();
  return <PricingView isSignedIn={Boolean(user)} />;
}

export default function PricingPage() {
  return (
    <div className="container mx-auto px-4 py-10">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <PricingContent />
      </Suspense>
    </div>
  );
}
