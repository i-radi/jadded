import { titleMetadata } from "@/lib/i18n/server";
import { Suspense } from "react";
import { EditPanel } from "@/app/[lang]/account/edit/edit-panel";

export const generateMetadata = titleMetadata("page.account");

export default function EditProfilePage() {
  return (
    <section className="container mx-auto max-w-2xl px-4 py-10">
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <EditPanel />
      </Suspense>
    </section>
  );
}
