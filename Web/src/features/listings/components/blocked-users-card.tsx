"use client";

import { useState } from "react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useI18n } from "@/hooks/use-i18n";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { BLOCKED_PAGE_SIZE } from "@/features/listings/api/blocks-api";
import {
  useBlockedUsers,
  useUnblockUser,
} from "@/features/listings/hooks/use-blocks";

/** Account page section: who I blocked, with unblock. */
export function BlockedUsersCard() {
  const { lang, t } = useI18n();
  const [page, setPage] = useState(1);
  const { data, isPending, isError, error, refetch } = useBlockedUsers(page);
  const unblockMutation = useUnblockUser();
  const lastPage = data
    ? Math.max(1, Math.ceil(data.totalCount / BLOCKED_PAGE_SIZE))
    : 1;
  // Unblocking the only row of the last page leaves it empty.
  if (data && page > lastPage) setPage(lastPage);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("blocks.title")}</CardTitle>
        <CardDescription>{t("blocks.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {isPending ? (
          <div className="h-16 animate-pulse rounded-lg bg-muted/40" />
        ) : isError ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{getUserFriendlyErrorMessage(error, lang)}</span>
              <Button variant="outline" onClick={() => refetch()}>
                {t("subscription.retryPaymentCta")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : data.items.length === 0 ? (
          <p className="text-muted-foreground">{t("blocks.empty")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.items.map((user) => (
              <li key={user.userId} className="flex items-center gap-3 py-2">
                <UserAvatar
                  name={user.displayName}
                  avatarUrl={user.avatarUrl}
                  size="md"
                />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {user.displayName}
                </span>
                <Button
                  variant="outline"
                  className="min-h-11"
                  aria-label={`${t("blocks.unblockBtn")} ${user.displayName}`}
                  disabled={unblockMutation.isPending}
                  onClick={() => unblockMutation.mutate(user.userId)}
                >
                  {t("blocks.unblockBtn")}
                </Button>
              </li>
            ))}
          </ul>
        )}

        {lastPage > 1 ? (
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              {t("blocks.previous")}
            </Button>
            <span dir="ltr">
              {page} / {lastPage}
            </span>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={page >= lastPage}
              onClick={() => setPage(page + 1)}
            >
              {t("blocks.next")}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
