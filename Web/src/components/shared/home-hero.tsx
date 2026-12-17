"use client";

import Link from "next/link";
import { MapPin, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";

export function HomeHero() {
  const { t } = useI18n();

  return (
    <section className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-accent/30 p-8 text-start shadow-xs sm:p-10">
      <div className="flex flex-wrap items-center gap-2">
        <Badge className="bg-primary text-primary-foreground">
          {t("brand.regionBadge")}
        </Badge>
        <Badge variant="outline" className="border-warning/50 bg-warning/10 text-foreground">
          {t("brand.tagline")}
        </Badge>
      </div>

      <h1 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
        {t("home.heroTitle")}
      </h1>

      <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
        {t("home.heroSubtitle")}
      </p>

      <div className="mt-6 flex flex-wrap gap-2.5 text-xs font-medium text-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5">
          <ShieldCheck className="size-4 text-primary" />
          {t("home.pillCondition")}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5">
          <Users className="size-4 text-primary" />
          {t("home.pillIndividuals")}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5">
          <MapPin className="size-4 text-warning" />
          {t("home.pillProximity")}
        </span>
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Link href="/register" className={buttonVariants({ size: "lg" })}>
          {t("home.ctaSell")}
        </Link>
        <a
          href="#catalog-section"
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          {t("home.ctaBrowse")}
        </a>
      </div>
    </section>
  );
}
