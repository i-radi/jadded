"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { env } from "@/config/env";
import type { DeleteAccountProof } from "@/features/auth/api/auth-api";
import { GoogleIdentityButton } from "@/features/auth/components/google-identity-button";
import { PasswordField } from "@/features/auth/components/password-field";
import { useDeleteAccount } from "@/features/auth/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";

interface DeleteAccountCardProps {
  email: string;
  hasPassword: boolean;
  /** Absent on older responses: Google is then offered as before. */
  linkedProviders?: string[];
}

/** Deleting needs proof of identity: the password, or Google again (R33). */
export function DeleteAccountCard({
  email,
  hasPassword,
  linkedProviders,
}: DeleteAccountCardProps) {
  const [open, setOpen] = useState(false);
  const deleteMutation = useDeleteAccount();
  const { lang, t } = useI18n();
  const form = useForm<{ password: string }>({
    defaultValues: { password: "" },
  });

  const offersGoogle = linkedProviders?.includes("google") ?? true;
  const appleOnly = !offersGoogle && linkedProviders?.includes("apple");

  const submit = (proof: DeleteAccountProof) => {
    if (deleteMutation.isPending) return;
    deleteMutation.mutate(proof);
  };

  const cancel = () => {
    setOpen(false);
    form.reset();
    deleteMutation.reset();
  };

  const cancelButton = (
    <Button
      variant="outline"
      className="min-h-11"
      disabled={deleteMutation.isPending}
      onClick={cancel}
    >
      {t("account.cancel")}
    </Button>
  );

  const setPasswordHref = `/forgot-password?${new URLSearchParams({
    email,
    intent: "set-password",
  }).toString()}`;

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="size-5 shrink-0" />
          <span>{t("account.deleteTitle")}</span>
        </CardTitle>
        <CardDescription>{t("account.deleteDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {deleteMutation.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {getUserFriendlyErrorMessage(deleteMutation.error, lang)}
            </AlertDescription>
          </Alert>
        ) : null}

        {!open ? (
          <Button
            variant="destructive"
            className="min-h-11"
            onClick={() => setOpen(true)}
          >
            <Trash2 className="size-4" />
            {t("account.deleteBtn")}
          </Button>
        ) : hasPassword ? (
          <form
            noValidate
            className="space-y-4"
            onSubmit={form.handleSubmit(({ password }) =>
              submit({ password })
            )}
          >
            <PasswordField
              id="delete-account-password"
              label={t("account.deletePasswordLabel")}
              autoComplete="current-password"
              error={form.formState.errors.password?.message}
              {...form.register("password", {
                required: t("val.currentPasswordRequired"),
              })}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="submit"
                variant="destructive"
                className="min-h-11"
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Trash2 className="size-4" />
                )}
                {t("account.deleteConfirm")}
              </Button>
              {cancelButton}
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {offersGoogle && env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? (
              <>
                <p className="text-sm">{t("account.deleteGoogleHint")}</p>
                <div
                  className={
                    deleteMutation.isPending
                      ? "pointer-events-none opacity-60"
                      : undefined
                  }
                >
                  <GoogleIdentityButton
                    text="continue_with"
                    onCredential={(idToken) =>
                      submit({ provider: "google", idToken })
                    }
                  />
                </div>
              </>
            ) : null}
            {/* Apple-only accounts have nothing to re-confirm with on the web. */}
            <p className="text-sm text-muted-foreground">
              {t(
                appleOnly
                  ? "account.deleteAppleHint"
                  : "account.deleteSetPasswordHint"
              )}{" "}
              <Link
                href={setPasswordHref}
                className="inline-block py-3 font-medium text-primary underline"
              >
                {t("account.setPasswordBtn")}
              </Link>
            </p>
            {cancelButton}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
