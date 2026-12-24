import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SellListingForm } from "@/app/sell/sell-listing-form";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Sell an Item",
};

async function SellGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/sell");
  }

  return <SellListingForm phoneNumber={user.phoneNumber ?? null} />;
}

export default function SellPage() {
  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <SellGuard />
      </Suspense>
    </div>
  );
}
