import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  AdminPlansHeader,
  AdminPlansTable,
  FeatureFlagsForm,
} from "@/features/admin-plans";
import { getSessionUser } from "@/lib/auth/session";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("adminPlans.pageTitle");

async function AdminPlansGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/admin/plans");
  }
  const isAdmin =
    user.role === "Admin" ||
    (Array.isArray(user.roles) && user.roles.includes("Admin"));
  if (!isAdmin) {
    redirect("/");
  }

  return (
    <div className="space-y-8">
      <AdminPlansTable />
      <FeatureFlagsForm />
    </div>
  );
}

export default function AdminPlansPage() {
  return (
    <section className="container mx-auto space-y-6 px-4 py-8">
      <AdminPlansHeader />

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <AdminPlansGuard />
      </Suspense>
    </section>
  );
}
