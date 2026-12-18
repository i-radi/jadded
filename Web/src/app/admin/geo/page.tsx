import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, MapPinned } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { AdminGeoTable } from "@/features/admin-geo";
import { getSessionUser } from "@/lib/auth/session";

async function AdminGeoGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/admin/geo");
  }
  const isAdmin =
    user.role === "Admin" ||
    (Array.isArray(user.roles) && user.roles.includes("Admin"));
  if (!isAdmin) {
    redirect("/");
  }

  return <AdminGeoTable />;
}

export default function AdminGeoPage() {
  return (
    <section className="container mx-auto space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <MapPinned className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              المحافظات والمناطق وقوائم الانتظار
            </h1>
            <p className="text-sm text-muted-foreground">
              تفعيل أو إيقاف التغطية الجغرافية ومتابعة طلبات قوائم الانتظار.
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
        <AdminGeoGuard />
      </Suspense>
    </section>
  );
}
