import { Suspense } from "react";
import { AccountSettingsPanel } from "@/features/auth/components/account-settings-panel";

export default function AccountPage() {
  return (
    <section className="container mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">إعدادات الحساب</h1>
        <p className="text-sm text-muted-foreground">
          عرض بيانات ملفك الشخصي وإدارة حذف الحساب.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <AccountSettingsPanel />
      </Suspense>
    </section>
  );
}
