import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertSettingsCard, DashboardKpis } from "@/features/admin-dashboard";
import { getSessionUser } from "@/lib/auth/session";
import { getTranslator, titleMetadata } from "@/lib/i18n/server";

const ADMIN_MODULES = [
  { title: "adminHome.users", subtitle: "adminHome.usersSub", href: "/admin/users" },
  { title: "adminHome.moderation", subtitle: "adminHome.moderationSub", href: "/admin/moderation" },
  { title: "adminHome.listings", subtitle: "adminHome.listingsSub", href: "/admin/listings" },
  { title: "adminHome.payments", subtitle: "adminHome.paymentsSub", href: "/admin/payments" },
  { title: "adminHome.plans", subtitle: "adminHome.plansSub", href: "/admin/plans" },
  { title: "adminHome.geo", subtitle: "adminHome.geoSub", href: "/admin/geo" },
  { title: "adminHome.categories", subtitle: "adminHome.categoriesSub", href: "/admin/categories" },
  { title: "adminHome.reports", subtitle: "adminHome.reportsSub", href: "/admin/reports" },
  { title: "adminHome.audit", subtitle: "adminHome.auditSub", href: "/admin/audit" },
] as const;

async function AdminPortalContent() {
  const t = await getTranslator();
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/admin");
  }

  const isAdmin =
    user.role === "Admin" ||
    (Array.isArray(user.roles) && user.roles.includes("Admin"));
  if (!isAdmin) {
    redirect("/");
  }

  return (
    <section className="container mx-auto space-y-6 px-4 py-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {t("adminHome.title")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t("adminHome.welcome")
                .replace("{name}", user.fullName)
                .replace("{email}", user.email)}
            </p>
          </div>
        </div>
      </div>

      <DashboardKpis />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ADMIN_MODULES.map((mod) => (
          <Link key={mod.href} href={mod.href} className="block">
            <Card className="h-full border-primary/40 transition-colors hover:bg-muted/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-primary">{t(mod.title)}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{t(mod.subtitle)}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <AlertSettingsCard />
    </section>
  );
}

export const generateMetadata = titleMetadata("adminHome.title");

export default async function AdminPortalPage() {
  const t = await getTranslator();

  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-8 text-sm text-muted-foreground">
          {t("adminHome.loading")}
        </div>
      }
    >
      <AdminPortalContent />
    </Suspense>
  );
}
