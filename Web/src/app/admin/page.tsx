import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionUser } from "@/lib/auth/session";

const ADMIN_MODULES = [
  { title: "المستخدمين والتجار والحظر", subtitle: "Users & Merchant Verification", href: "/admin/users" },
  { title: "طابور مراجعة الإعلانات", subtitle: "Moderation Queue (FIFO)", href: "/admin/moderation" },
  { title: "تأكيد تحويلات إنستاباي وفودافون كاش", subtitle: "Manual Payments (Sprint 7)", href: null },
  { title: "المحافظات والمناطق النشطة", subtitle: "Geo Rollout & Waitlist Demand", href: "/admin/geo" },
  { title: "التصنيفات وحدود الأسعار", subtitle: "Categories & Moderation Rules", href: "/admin/categories" },
  { title: "البلاغات والإخفاء التلقائي", subtitle: "Abuse Reports Queue", href: "/admin/reports" },
] as const;

async function AdminPortalContent() {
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
            <h1 className="text-2xl font-bold tracking-tight">لوحة تحكم جَدِّد</h1>
            <p className="text-sm text-muted-foreground">
              مرحباً {user.fullName} ({user.email}) — صلاحية Admin مفعّلة
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ADMIN_MODULES.map((mod) =>
          mod.href ? (
            <Link key={mod.title} href={mod.href} className="block">
              <Card className="h-full border-primary/40 transition-colors hover:bg-muted/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-primary">{mod.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{mod.subtitle}</p>
                </CardContent>
              </Card>
            </Link>
          ) : (
            <Card key={mod.title}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{mod.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{mod.subtitle}</p>
              </CardContent>
            </Card>
          )
        )}
      </div>
    </section>
  );
}

export default function AdminPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-8 text-sm text-muted-foreground">
          جارٍ التحميل...
        </div>
      }
    >
      <AdminPortalContent />
    </Suspense>
  );
}
