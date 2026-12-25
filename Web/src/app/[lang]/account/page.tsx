import { Suspense } from "react";
import { AccountPanel } from "@/app/[lang]/account/account-panel";
import { AccountHeading } from "@/features/auth/components/account-heading";

export default function AccountPage() {
  return (
    <section className="container mx-auto max-w-2xl space-y-6 px-4 py-10">
      <AccountHeading />
      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <AccountPanel />
      </Suspense>
    </section>
  );
}
