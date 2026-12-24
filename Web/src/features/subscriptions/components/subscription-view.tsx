"use client";

import { useMemo } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, Lock, Sparkles } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import { getSubscriptionAnalyticsColumns } from "@/features/subscriptions/components/subscription-analytics-columns";
import {
  useMySubscription,
  usePlans,
} from "@/features/subscriptions/hooks/use-subscriptions";
import type {
  MySubscription,
  SubscriptionListingStats,
} from "@/features/subscriptions/types";
import {
  buildPricingReturnPath,
  formatDate,
  getPendingKind,
  getPlanName,
  getQuotaPercent,
} from "@/features/subscriptions/utils/subscription-utils";

function PendingBanner({
  subscription,
  planName,
}: {
  subscription: MySubscription;
  planName: string;
}) {
  const { t } = useI18n();
  const pending = subscription.pending;
  const kind = getPendingKind(pending);
  if (!pending || !kind) return null;

  const retryHref = buildPricingReturnPath(pending.planCode);

  if (kind === "manualPending") {
    return (
      <Alert>
        <Clock className="size-4" />
        <AlertDescription>
          <strong>{t("subscription.pendingManualTitle")}</strong>{" "}
          {t("subscription.pendingManualDesc").replace("{plan}", planName)}
        </AlertDescription>
      </Alert>
    );
  }

  if (kind === "manualRejected") {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="size-4" />
        <AlertDescription className="space-y-2">
          <p>
            <strong>{t("subscription.rejectedTitle")}</strong>{" "}
            {t("subscription.rejectedDesc").replace("{plan}", planName)}
          </p>
          {pending.manualProofNote ? (
            <p>
              <strong>{t("subscription.adminNote")}</strong>{" "}
              <span dir="auto">{pending.manualProofNote}</span>
            </p>
          ) : null}
          <Link
            href={retryHref}
            className={buttonVariants({ size: "sm", variant: "outline" })}
          >
            {t("subscription.resubmitCta")}
          </Link>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert>
      <Clock className="size-4" />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <strong>{t("subscription.pendingOnlineTitle")}</strong>{" "}
          {t("subscription.pendingOnlineDesc").replace("{plan}", planName)}
        </span>
        <Link
          href={retryHref}
          className={buttonVariants({ size: "sm", variant: "outline" })}
        >
          {t("subscription.retryPaymentCta")}
        </Link>
      </AlertDescription>
    </Alert>
  );
}

export function SubscriptionView() {
  const { lang, t } = useI18n();
  const { data, isLoading, isError, error, refetch } = useMySubscription();
  const { data: plansData } = usePlans();

  const columns = useMemo(
    () => getSubscriptionAnalyticsColumns({ t, lang }),
    [t, lang]
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-40 animate-pulse rounded-xl border border-border bg-muted/40" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>
            <strong>{t("subscription.loadErrorTitle")}</strong>{" "}
            {error ? getUserFriendlyErrorMessage(error, lang) : null}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => refetch()}
          >
            {t("subscription.retryPaymentCta")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const sourceLabel =
    data.source === "Subscription"
      ? t("subscription.sourceSubscription")
      : data.source === "LaunchPromo"
        ? t("subscription.sourceLaunchPromo")
        : t("subscription.sourceFree");
  const quotaPercent = getQuotaPercent(data.usedSlots, data.maxSlots);
  const isQuotaFull = data.remainingSlots !== null && data.remainingSlots <= 0;
  const pendingPlan = data.pending
    ? plansData?.plans.find((p) => p.code === data.pending?.planCode)
    : undefined;
  const pendingPlanName = pendingPlan
    ? getPlanName(pendingPlan, lang)
    : (data.pending?.planCode ?? "");

  return (
    <div className="space-y-6">
      <div className="text-start">
        <h1 className="text-2xl font-bold tracking-tight">
          {t("subscription.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("subscription.subtitle")}
        </p>
      </div>

      <PendingBanner subscription={data} planName={pendingPlanName} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="border-border">
          <CardHeader className="space-y-2 text-start">
            <CardDescription>{t("subscription.planLabel")}</CardDescription>
            <CardTitle className="text-xl">
              {getPlanName(data.plan, lang)}
            </CardTitle>
            <div>
              <Badge
                variant={data.source === "Free" ? "outline" : "secondary"}
                className="gap-1"
              >
                {data.source === "LaunchPromo" ? (
                  <Sparkles className="size-3" />
                ) : null}
                {sourceLabel}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5 text-start text-sm text-muted-foreground">
            {data.startsAt ? (
              <p>
                {t("subscription.startsAt")}{" "}
                <span className="font-medium text-foreground">
                  {formatDate(data.startsAt, lang)}
                </span>
              </p>
            ) : null}
            {data.endsAt ? (
              <p>
                {t("subscription.endsAt")}{" "}
                <span className="font-medium text-foreground">
                  {formatDate(data.endsAt, lang)}
                </span>
              </p>
            ) : null}
            <p>
              {t("subscription.durationInfo").replace(
                "{days}",
                String(data.plan.listingDurationDays)
              )}
            </p>
            <Link
              href="/pricing"
              className={buttonVariants({
                size: "sm",
                variant: data.source === "Subscription" ? "outline" : "default",
                className: "mt-2",
              })}
            >
              {data.source === "Subscription"
                ? t("subscription.renewCta")
                : t("subscription.upgradeCta")}
            </Link>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="space-y-2 text-start">
            <CardDescription>{t("subscription.slotsTitle")}</CardDescription>
            <CardTitle className="text-xl">
              {data.maxSlots === null
                ? t("subscription.slotsUnlimited").replace(
                    "{used}",
                    String(data.usedSlots)
                  )
                : t("subscription.slotsUsed")
                    .replace("{used}", String(data.usedSlots))
                    .replace("{max}", String(data.maxSlots))}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-start text-sm text-muted-foreground">
            {quotaPercent !== null ? (
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={quotaPercent}
                aria-label={t("subscription.slotsTitle")}
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className={
                    isQuotaFull ? "h-full bg-destructive" : "h-full bg-primary"
                  }
                  style={{ inlineSize: `${quotaPercent}%` }}
                />
              </div>
            ) : null}
            {data.remainingSlots !== null ? (
              <p className={isQuotaFull ? "font-medium text-destructive" : ""}>
                {t("subscription.slotsRemaining").replace(
                  "{remaining}",
                  String(Math.max(0, data.remainingSlots))
                )}
              </p>
            ) : (
              <p>{t("common.unlimited")}</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="space-y-2 text-start">
            <CardDescription>{t("subscription.boostsTitle")}</CardDescription>
            <CardTitle className="text-xl">
              {t("subscription.boostsRemaining").replace(
                "{count}",
                String(Math.max(0, data.boostsRemaining))
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-start text-sm text-muted-foreground">
            {data.source !== "Subscription" ? (
              <p>{t("subscription.boostsNeedPlan")}</p>
            ) : null}
            <Link
              href="/my-listings"
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              {t("nav.myListings")}
            </Link>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="text-start">
          <h2 className="text-lg font-semibold">
            {t("subscription.analyticsTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("subscription.analyticsSubtitle")}
          </p>
        </div>

        {!data.analyticsEnabled ? (
          <Card className="border-dashed border-border bg-muted/30">
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Lock className="size-6" />
              </span>
              <div className="space-y-1">
                <p className="text-base font-semibold">
                  {t("subscription.lockedTitle")}
                </p>
                <p className="mx-auto max-w-md text-sm text-muted-foreground">
                  {t("subscription.lockedDesc")}
                </p>
              </div>
              <Link href="/pricing" className={buttonVariants({ size: "sm" })}>
                {t("subscription.upgradeCta")}
              </Link>
            </CardContent>
          </Card>
        ) : data.listings.length === 0 ? (
          <EmptyState
            title={t("subscription.noListingsTitle")}
            description={t("subscription.noListingsDesc")}
          />
        ) : (
          <DataTable<SubscriptionListingStats, unknown>
            mode="client"
            columns={columns}
            data={data.listings}
            enableColumnFilters={false}
            globalSearchPlaceholder={t("subscription.searchPlaceholder")}
            pageSizeOptions={[10, 20, 50]}
            defaultPageSize={10}
            getRowId={(row) => row.id}
          />
        )}
      </section>
    </div>
  );
}
