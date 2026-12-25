import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getTranslator } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getTranslator();

  return (
    <div className="container mx-auto flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
        404
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{t("notFound.title")}</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {t("notFound.body")}
      </p>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>
        <ArrowLeft className="me-2 size-4 rtl:rotate-180" />
        {t("notFound.back")}
      </Link>
    </div>
  );
}
