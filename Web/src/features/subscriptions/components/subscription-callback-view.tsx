"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Loader2, SearchX, XCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { isAppError } from "@/lib/errors/app-error";
import { useI18n } from "@/hooks/use-i18n";
import { subscriptionsKeys } from "@/features/subscriptions/api/query-keys";
import { useSubscriptionStatus } from "@/features/subscriptions/hooks/use-subscriptions";
import {
  CALLBACK_POLL_INTERVAL_MS,
  CALLBACK_POLL_TIMEOUT_MS,
  formatDate,
  getCallbackPhase,
  shouldPollSubscription,
} from "@/features/subscriptions/utils/subscription-utils";

interface SubscriptionCallbackViewProps {
  subscriptionId: string | null;
}

export function SubscriptionCallbackView({
  subscriptionId,
}: SubscriptionCallbackViewProps) {
  const { lang, t } = useI18n();
  const queryClient = useQueryClient();
  const [timedOut, setTimedOut] = useState(false);

  const resolvePhase = (status: string | undefined, error: unknown) =>
    getCallbackPhase({
      subscriptionId,
      status,
      notFound: isAppError(error) && error.status === 404,
      timedOut,
    });

  const statusQuery = useSubscriptionStatus(subscriptionId, {
    pollIntervalMs: CALLBACK_POLL_INTERVAL_MS,
    shouldPoll: (data, error) =>
      shouldPollSubscription(resolvePhase(data?.status, error)),
  });

  const phase = resolvePhase(statusQuery.data?.status, statusQuery.error);

  useEffect(() => {
    if (!subscriptionId) return;
    const timer = setTimeout(
      () => setTimedOut(true),
      CALLBACK_POLL_TIMEOUT_MS
    );
    return () => clearTimeout(timer);
  }, [subscriptionId]);

  useEffect(() => {
    if (phase === "success") {
      // The plan, quota and boosts changed — refresh anything that shows them.
      void queryClient.invalidateQueries({ queryKey: subscriptionsKeys.me() });
    }
  }, [phase, queryClient]);

  const endsAt = formatDate(statusQuery.data?.endsAt, lang);

  const content = {
    missing: {
      icon: <SearchX className="size-12 text-muted-foreground" />,
      title: t("subCallback.missingTitle"),
      desc: t("subCallback.missingDesc"),
    },
    checking: {
      icon: <Loader2 className="size-12 animate-spin text-primary" />,
      title: t("subCallback.checkingTitle"),
      desc: t("subCallback.checkingDesc"),
    },
    success: {
      icon: <CheckCircle2 className="size-12 text-success" />,
      title: t("subCallback.successTitle"),
      desc: endsAt
        ? `${t("subCallback.successDesc")} ${t("subCallback.successUntil").replace("{date}", endsAt)}`
        : t("subCallback.successDesc"),
    },
    failed: {
      icon: <XCircle className="size-12 text-destructive" />,
      title: t("subCallback.failedTitle"),
      desc: t("subCallback.failedDesc"),
    },
    timeout: {
      icon: <Clock className="size-12 text-warning" />,
      title: t("subCallback.timeoutTitle"),
      desc: t("subCallback.timeoutDesc"),
    },
  }[phase];

  return (
    <Card className="mx-auto w-full max-w-md border-border shadow-sm">
      <CardContent
        className="flex flex-col items-center gap-4 py-10 text-center"
        aria-live="polite"
      >
        {content.icon}
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold">{content.title}</h1>
          <p className="text-sm text-muted-foreground">{content.desc}</p>
        </div>
        {phase !== "checking" ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link href="/subscription" className={buttonVariants({})}>
              {t("subCallback.goToSubscription")}
            </Link>
            {phase === "failed" || phase === "missing" ? (
              <Link
                href="/pricing"
                className={buttonVariants({ variant: "outline" })}
              >
                {t("subCallback.backToPricing")}
              </Link>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
