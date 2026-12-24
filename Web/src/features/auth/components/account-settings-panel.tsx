"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  AlertTriangle,
  BadgeCheck,
  Loader2,
  MessageCircle,
  Trash2,
} from "lucide-react";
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
import { authKeys } from "@/features/auth/api/auth-api";
import { AvatarUploader } from "@/features/auth/components/avatar-uploader";
import { PasswordSettingsCard } from "@/features/auth/components/password-settings-card";
import { useCurrentUser, useDeleteAccount } from "@/features/auth/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";

interface AccountSettingsPanelProps {
  /**
   * Renders the WhatsApp phone-verification dialog (composed by the page so
   * this feature stays independent of the phone-verification feature).
   */
  renderPhoneVerification?: (controls: {
    phoneNumber: string;
    onVerified: () => void;
    onClose: () => void;
  }) => ReactNode;
}

export function AccountSettingsPanel({
  renderPhoneVerification,
}: AccountSettingsPanelProps = {}) {
  const queryClient = useQueryClient();
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);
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
  const phoneNumber = user.phoneNumber?.trim() || "";
  const isPhoneVerified = user.isPhoneVerified === true;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 break-words">
              <CardTitle>{user.fullName}</CardTitle>
              <CardDescription className="break-all">{user.email}</CardDescription>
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
          <div className="pb-2">
            <AvatarUploader name={user.fullName} avatarUrl={user.avatarUrl} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p>
              <strong className="text-foreground">
                {t("account.phoneLabel")}
              </strong>{" "}
              <span dir="ltr">{phoneNumber || t("account.notProvided")}</span>
            </p>
            {phoneNumber ? (
              isPhoneVerified ? (
                <Badge className="gap-1">
                  <BadgeCheck className="size-3.5" />
                  {t("account.phoneVerified")}
                </Badge>
              ) : (
                <>
                  <Badge variant="outline">{t("account.phoneUnverified")}</Badge>
                  {renderPhoneVerification ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setPhoneDialogOpen(true)}
                    >
                      <MessageCircle className="size-3.5" />
                      {t("account.verifyPhoneBtn")}
                    </Button>
                  ) : null}
                </>
              )
            ) : null}
          </div>
          {isMerchant && user.showroomName ? (
            <p>
              <strong className="text-foreground">{t("account.showroomLabel")}</strong>{" "}
              {user.showroomName}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <PasswordSettingsCard
        email={user.email}
        hasPassword={user.hasPassword !== false}
      />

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

      {phoneDialogOpen && renderPhoneVerification && phoneNumber
        ? renderPhoneVerification({
            phoneNumber,
            onClose: () => setPhoneDialogOpen(false),
            onVerified: () => {
              setPhoneDialogOpen(false);
              // /api/auth/me re-reads the profile and refreshes the session cookie.
              void queryClient.invalidateQueries({ queryKey: authKeys.me() });
            },
          })
        : null}
    </div>
  );
}
