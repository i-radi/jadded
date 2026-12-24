import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SubscriptionCallbackView } from "@/features/subscriptions";
import { getSessionUser } from "@/lib/auth/session";
import { getServerPublicConfig } from "@/lib/config/public-config-server";

export const metadata: Metadata = {
  title: "Payment Status",
  robots: { index: false },
};

const GUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function CallbackContent({
  searchParams,
}: {
  searchParams: Promise<{ subscriptionId?: string | string[] }>;
}) {
  if (!(await getServerPublicConfig()).paidPlansEnabled) {
    redirect("/");
  }

  const { subscriptionId } = await searchParams;
  const rawId = Array.isArray(subscriptionId)
    ? subscriptionId[0]
    : subscriptionId;
  const id = rawId && GUID_PATTERN.test(rawId) ? rawId : null;

  const user = await getSessionUser();
  if (!user) {
    const returnPath = id
      ? `/subscription/callback?subscriptionId=${id}`
      : "/subscription";
    redirect(`/login?redirect=${encodeURIComponent(returnPath)}`);
  }

  return <SubscriptionCallbackView subscriptionId={id} />;
}

export default function SubscriptionCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ subscriptionId?: string | string[] }>;
}) {
  return (
    <div className="container mx-auto flex min-h-[60vh] items-center justify-center px-4 py-12">
      <Suspense
        fallback={
          <div className="h-64 w-full max-w-md animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <CallbackContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
