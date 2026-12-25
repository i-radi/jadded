import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { AdminAuditTable } from "@/features/admin-audit";
import { getSessionUser } from "@/lib/auth/session";
import { getTranslator, titleMetadata } from "@/lib/i18n/server";

async function AdminAuditGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/admin/audit");
  }
  const isAdmin =
    user.role === "Admin" ||
    (Array.isArray(user.roles) && user.roles.includes("Admin"));
  if (!isAdmin) {
    redirect("/");
  }

  return <AdminAuditTable />;
}

export const generateMetadata = titleMetadata("adminAudit.title");

export default async function AdminAuditPage() {
  const t = await getTranslator();

  return (
    <section className="container mx-auto space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-start">
          <h1 className="text-2xl font-bold tracking-tight">
            {t("adminAudit.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("adminAudit.subtitle")}
          </p>
        </div>
        <Link
          href="/admin"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowRight className="size-4 rtl:rotate-180" />
          <span>{t("admin.backToDashboard")}</span>
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <AdminAuditGuard />
      </Suspense>
    </section>
  );
}
