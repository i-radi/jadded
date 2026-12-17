"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, BadgeCheck, Loader2, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useCurrentUser, useDeleteAccount } from "@/features/auth/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";

export function AccountSettingsPanel() {
  const { data: user, isLoading } = useCurrentUser();
  const deleteMutation = useDeleteAccount();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { t } = useI18n();

  if (isLoading) {
    return (
      <div className="h-48 animate-pulse rounded-xl border border-border bg-muted/40" />
    );
  }

  if (!user) {
    return (
      <Alert>
        <AlertDescription>
          <Link href="/login" className="font-medium text-primary underline">
            {t("account.signInPrompt")}
          </Link>
        </AlertDescription>
      </Alert>
    );
  }

  const isMerchant = user.accountType === "Merchant";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{user.fullName}</CardTitle>
              <CardDescription>{user.email}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                {isMerchant ? t("auth.merchant") : t("auth.individual")}
              </Badge>
              {user.isVerifiedMerchant ? (
                <Badge className="gap-1">
                  <BadgeCheck className="size-3.5" />
                  {t("auth.verifiedMerchant")}
                </Badge>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            <strong className="text-foreground">{t("account.phoneLabel")}</strong>{" "}
            <span dir="ltr">{user.phoneNumber || t("account.notProvided")}</span>
          </p>
          {isMerchant && user.showroomName ? (
            <p>
              <strong className="text-foreground">{t("account.showroomLabel")}</strong>{" "}
              {user.showroomName}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5" />
            <span>{t("account.deleteTitle")}</span>
          </CardTitle>
          <CardDescription>{t("account.deleteDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          {!confirmOpen ? (
            <Button
              variant="destructive"
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 className="size-4" />
              {t("account.deleteBtn")}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
              >
                {deleteMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Trash2 className="size-4" />
                )}
                {t("account.deleteConfirm")}
              </Button>
              <Button
                variant="outline"
                disabled={deleteMutation.isPending}
                onClick={() => setConfirmOpen(false)}
              >
                {t("account.cancel")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
