"use client";

import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/hooks/use-i18n";
import { formatDate, formatDateTime, formatNumber } from "@/lib/i18n/format";
import { useAdminDashboardKpis } from "@/features/admin-dashboard/hooks/use-admin-dashboard";
import type { DashboardPeriodKey } from "@/features/admin-dashboard/types";

const PERIODS = [
  { key: "today", label: "adminDashboard.today" },
  { key: "last7", label: "adminDashboard.last7" },
  { key: "last30", label: "adminDashboard.last30" },
] as const;

function Kpi({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="min-w-0 space-y-1 p-4 text-start">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="break-words text-2xl font-bold">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </Card>
  );
}

export function DashboardKpis() {
  const { lang, t } = useI18n();
  const { data, isLoading, isError, refetch } = useAdminDashboardKpis();
  const [periodKey, setPeriodKey] = useState<DashboardPeriodKey>("today");

  if (isLoading) {
    return (
      <div
        aria-label={t("adminHome.loading")}
        className="h-48 animate-pulse rounded-xl border border-border bg-muted/40"
      />
    );
  }
  if (isError || !data) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{t("adminDashboard.loadError")}</span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            {t("adminModeration.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const num = (value: number) => formatNumber(value, lang);
  const percent = (value: number) =>
    formatNumber(value, lang, {
      style: "percent",
      maximumFractionDigits: 1,
    });
  const { snapshot } = data;
  const period = data.periods[periodKey];
  const contacted = period.contactedWithin7d;
  const sourceLabel = (source: string) =>
    source === "direct"
      ? t("adminDashboard.sourceDirect")
      : source === "other"
        ? t("adminDashboard.sourceOther")
        : source;

  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="kpi-now">
        <h2 id="kpi-now" className="text-start text-lg font-semibold">
          {t("adminDashboard.now")}
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi
            label={t("adminDashboard.activeListings")}
            value={num(snapshot.activeIndividual + snapshot.activeMerchant)}
            hint={t("adminDashboard.activeSplit")
              .replace("{individual}", num(snapshot.activeIndividual))
              .replace("{merchant}", num(snapshot.activeMerchant))}
          />
          <Kpi
            label={t("adminDashboard.merchantShare")}
            value={
              snapshot.merchantShare === null
                ? "—"
                : percent(snapshot.merchantShare)
            }
            hint={
              snapshot.merchantShare === null
                ? t("adminDashboard.noActiveListings")
                : undefined
            }
          />
          <Kpi
            label={t("adminDashboard.awaitingReview")}
            value={num(snapshot.awaitingReview)}
            hint={
              snapshot.oldestReviewEnteredAt
                ? t("adminDashboard.oldest").replace(
                    "{date}",
                    formatDateTime(snapshot.oldestReviewEnteredAt, lang)
                  )
                : undefined
            }
          />
          <Kpi
            label={t("adminDashboard.overdue")}
            value={num(
              snapshot.overdueListings +
                snapshot.overdueReports +
                snapshot.overdueProofs
            )}
            hint={t("adminDashboard.overdueSplit")
              .replace("{listings}", num(snapshot.overdueListings))
              .replace("{reports}", num(snapshot.overdueReports))
              .replace("{proofs}", num(snapshot.overdueProofs))}
          />
        </div>
      </section>

      <section className="space-y-3">
        <div
          role="group"
          aria-label={t("adminDashboard.period")}
          className="flex flex-wrap gap-2"
        >
          {PERIODS.map((item) => (
            <Button
              key={item.key}
              type="button"
              className="min-h-11"
              variant={periodKey === item.key ? "default" : "outline"}
              aria-pressed={periodKey === item.key}
              onClick={() => setPeriodKey(item.key)}
            >
              {t(item.label)}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label={t("adminDashboard.newUsers")} value={num(period.newUsers)} />
          <Kpi
            label={t("adminDashboard.contactReveals")}
            value={num(period.contactReveals)}
            hint={t("adminDashboard.uniqueContacts").replace(
              "{count}",
              num(period.uniqueContacts)
            )}
          />
          <Kpi
            label={t("adminDashboard.contactedWithin7d")}
            value={contacted.share === null ? "—" : percent(contacted.share)}
            hint={
              contacted.share === null
                ? data.trackingSince
                  ? t("adminDashboard.notEnoughData").replace(
                      "{date}",
                      formatDate(data.trackingSince, lang, {
                        dateStyle: "medium",
                      })
                    )
                  : t("adminDashboard.notEnoughDataNoDate")
                : t("adminDashboard.cohort")
                    .replace("{contacted}", num(contacted.contacted))
                    .replace("{cohort}", num(contacted.cohort))
            }
          />
          <Kpi label={t("adminDashboard.waitlist")} value={num(period.waitlist)} />
        </div>

        <Card className="space-y-2 p-4 text-start">
          <h3 className="text-sm font-semibold">{t("adminDashboard.sources")}</h3>
          {period.utm.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("adminDashboard.noSignups")}
            </p>
          ) : (
            <ul className="space-y-1 text-sm">
              {period.utm.map((row) => (
                <li key={row.source} className="flex justify-between gap-3">
                  <span className="min-w-0 break-all">
                    {sourceLabel(row.source)}
                  </span>
                  <span className="font-mono">{num(row.count)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <p className="text-start text-xs text-muted-foreground">
          {t("adminDashboard.footnote").replace(
            "{date}",
            formatDateTime(data.generatedAt, lang)
          )}
        </p>
      </section>
    </div>
  );
}
