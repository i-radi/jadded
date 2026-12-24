"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { Check, Info, Sparkles } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { cn } from "@/lib/utils/cn";
import { useI18n } from "@/hooks/use-i18n";
import { PaymentDialog } from "@/features/subscriptions/components/payment-dialog";
import {
  useMySubscription,
  usePlans,
} from "@/features/subscriptions/hooks/use-subscriptions";
import type {
  LaunchPromo,
  SubscriptionPlan,
} from "@/features/subscriptions/types";
import {
  buildPricingLoginUrl,
  formatDate,
  formatEgp,
  getPlanName,
  hasProofUnderReview,
  isPlanPurchasable,
  isPromoPlan,
  STARTER_PLAN_CODE,
} from "@/features/subscriptions/utils/subscription-utils";

interface PricingViewProps {
  /** Resolved on the server from the session cookie. */
  isSignedIn: boolean;
}

function PlanCard({
  plan,
  promo,
  isCurrent,
  canRenew,
  onChoose,
}: {
  plan: SubscriptionPlan;
  promo: LaunchPromo;
  isCurrent: boolean;
  canRenew: boolean;
  onChoose: (plan: SubscriptionPlan) => void;
}) {
  const { lang, t } = useI18n();
  const purchasable = isPlanPurchasable(plan);
  const promoActive = isPromoPlan(plan, promo);
  const promoEnds = promoActive ? formatDate(promo.endsAt, lang) : "";

  const features: string[] = [
    plan.maxActiveListings === null
      ? t("pricing.listingsUnlimited")
      : t("pricing.listingsLimit").replace(
          "{count}",
          String(plan.maxActiveListings)
        ),
    t("pricing.duration").replace("{days}", String(plan.listingDurationDays)),
    plan.featuredBoostsPerMonth > 0
      ? t("pricing.boosts").replace(
          "{count}",
          String(plan.featuredBoostsPerMonth)
        )
      : t("pricing.noBoosts"),
  ];
  if (plan.priorityWeight > 0) features.push(t("pricing.priority"));
  if (plan.code !== STARTER_PLAN_CODE) features.push(t("pricing.analytics"));

  return (
    <Card
      className={cn(
        "flex h-full flex-col border-border",
        isCurrent && "border-primary ring-1 ring-primary"
      )}
    >
      <CardHeader className="space-y-3 text-start">
        <div className="flex min-h-6 flex-wrap items-center gap-2">
          {isCurrent ? <Badge>{t("pricing.currentPlan")}</Badge> : null}
          {promoActive ? (
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="size-3" />
              {t("pricing.promoBadge")}
            </Badge>
          ) : null}
        </div>
        <CardTitle className="text-xl">{getPlanName(plan, lang)}</CardTitle>
        <p className="flex flex-wrap items-baseline gap-1.5">
          {plan.monthlyPriceEgp > 0 ? (
            <>
              <span className="text-3xl font-bold text-foreground">
                {formatEgp(plan.monthlyPriceEgp, lang)}
              </span>
              <span className="text-sm text-muted-foreground">
                {t("pricing.perMonth")}
              </span>
            </>
          ) : (
            <span className="text-3xl font-bold text-foreground">
              {t("pricing.free")}
            </span>
          )}
        </p>
        {promoActive ? (
          <p className="text-xs font-medium text-primary">
            {promoEnds
              ? t("pricing.promoNoteUntil").replace("{date}", promoEnds)
              : t("pricing.promoNote")}
          </p>
        ) : null}
      </CardHeader>

      <CardContent className="flex-1 text-start">
        <ul className="space-y-2 text-sm">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </CardContent>

      <CardFooter>
        {purchasable ? (
          <Button
            type="button"
            className="w-full"
            variant={isCurrent ? "outline" : "default"}
            onClick={() => onChoose(plan)}
          >
            {canRenew ? t("pricing.renewPlan") : t("pricing.choosePlan")}
          </Button>
        ) : (
          <p className="w-full text-center text-xs text-muted-foreground">
            {t("pricing.freePlanCta")}
          </p>
        )}
      </CardFooter>
    </Card>
  );
}

export function PricingView({ isSignedIn }: PricingViewProps) {
  const router = useRouter();
  const { lang, t } = useI18n();
  const plansQuery = usePlans();
  const myQuery = useMySubscription(isSignedIn);
  // The chosen plan lives in the URL so it survives the login round-trip.
  const [planParam, setPlanParam] = useQueryState("plan", parseAsString);

  const plans = plansQuery.data?.plans ?? [];
  const promo = plansQuery.data?.launchPromo ?? {
    enabled: false,
    planCode: null,
    endsAt: null,
  };
  const my = myQuery.data;

  const selectedPlan =
    isSignedIn && planParam
      ? (plans.find((p) => p.code === planParam && isPlanPurchasable(p)) ??
        null)
      : null;

  const handleChoose = (plan: SubscriptionPlan) => {
    if (!isSignedIn) {
      router.push(buildPricingLoginUrl(plan.code));
      return;
    }
    void setPlanParam(plan.code);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-3xl font-bold tracking-tight">
          {t("pricing.title")}
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-muted-foreground">
          {t("pricing.subtitle")}
        </p>
      </div>

      {hasProofUnderReview(my) ? (
        <Alert>
          <Info className="size-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("pricing.pendingProofNotice")}</span>
            <Link
              href="/subscription"
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              {t("pricing.viewSubscription")}
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}

      {plansQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-80 animate-pulse rounded-xl border border-border bg-muted/40"
            />
          ))}
        </div>
      ) : plansQuery.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong>{t("pricing.loadErrorTitle")}</strong>{" "}
              {getUserFriendlyErrorMessage(plansQuery.error, lang)}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => plansQuery.refetch()}
            >
              {t("subscription.retryPaymentCta")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : plans.length === 0 ? (
        <EmptyState
          title={t("pricing.emptyTitle")}
          description={t("pricing.emptyDesc")}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {plans.map((plan) => {
              const isCurrent = Boolean(my && my.plan.code === plan.code);
              return (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  promo={promo}
                  isCurrent={isCurrent}
                  canRenew={isCurrent && my?.source === "Subscription"}
                  onChoose={handleChoose}
                />
              );
            })}
          </div>
          <p className="text-center text-xs text-muted-foreground">
            {t("pricing.switchNote")}
          </p>
        </>
      )}

      {selectedPlan ? (
        <PaymentDialog
          key={selectedPlan.id}
          plan={selectedPlan}
          onClose={() => void setPlanParam(null)}
        />
      ) : null}
    </div>
  );
}
