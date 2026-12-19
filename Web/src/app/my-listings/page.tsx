import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MyListingsView } from "@/features/listings";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "My Listings",
};

async function MyListingsGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/my-listings");
  }

  return <MyListingsView />;
}

export default function MyListingsPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <MyListingsGuard />
      </Suspense>
    </div>
  );
}
