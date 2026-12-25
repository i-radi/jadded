import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  AdminPaymentsHeader,
  AdminPaymentsTable,
  PaymentSettingsForm,
} from "@/features/admin-payments";
import { getSessionUser } from "@/lib/auth/session";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("adminPayments.pageTitle");

async function AdminPaymentsGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/admin/payments");
  }
  const isAdmin =
    user.role === "Admin" ||
    (Array.isArray(user.roles) && user.roles.includes("Admin"));
  if (!isAdmin) {
    redirect("/");
  }

  return (
    <div className="space-y-8">
      <AdminPaymentsTable />
      <PaymentSettingsForm />
    </div>
  );
}

export default function AdminPaymentsPage() {
  return (
    <section className="container mx-auto space-y-6 px-4 py-8">
      <AdminPaymentsHeader />

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <AdminPaymentsGuard />
      </Suspense>
    </section>
  );
}
