import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminListingsTable } from "@/features/admin-moderation";
import { getSessionUser } from "@/lib/auth/session";

async function AdminListingsGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/admin/listings");
  }
  const isAdmin =
    user.role === "Admin" ||
    (Array.isArray(user.roles) && user.roles.includes("Admin"));
  if (!isAdmin) {
    redirect("/");
  }

  return <AdminListingsTable />;
}

export default function AdminListingsPage() {
  return (
    <section className="container mx-auto px-4 py-8">
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <AdminListingsGuard />
      </Suspense>
    </section>
  );
}
