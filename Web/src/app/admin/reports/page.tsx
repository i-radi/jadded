import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Flag } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { AdminReportsTable } from "@/features/admin-reports";
import { getSessionUser } from "@/lib/auth/session";

async function AdminReportsGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/admin/reports");
  }
  const isAdmin =
    user.role === "Admin" ||
    (Array.isArray(user.roles) && user.roles.includes("Admin"));
  if (!isAdmin) {
    redirect("/");
  }

  return <AdminReportsTable />;
}

export default function AdminReportsPage() {
  return (
    <section className="container mx-auto space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Flag className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              طابور البلاغات والمخالفات
            </h1>
            <p className="text-sm text-muted-foreground">
              مراجعة بلاغات المشترين وتأييد المخالفات أو رفضها واتخاذ إجراءات بحق البائعين.
            </p>
          </div>
        </div>
        <Link
          href="/admin"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowRight className="size-4 rtl:rotate-180" />
          <span>العودة للوحة الإدارة</span>
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <AdminReportsGuard />
      </Suspense>
    </section>
  );
}
