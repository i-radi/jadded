"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PasswordField } from "@/features/auth/components/password-field";
import { useChangePassword } from "@/features/auth/hooks/use-auth";
import {
  createChangePasswordSchema,
  type ChangePasswordFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { isAppError } from "@/lib/errors/app-error";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";

interface PasswordSettingsCardProps {
  email: string;
  hasPassword: boolean;
}

function setPasswordHref(email: string) {
  const params = new URLSearchParams({ email, intent: "set-password" });
  return `/forgot-password?${params.toString()}`;
}

function ChangePasswordForm({ email }: { email: string }) {
  const changeMutation = useChangePassword();
  const { lang, t } = useI18n();
  const schema = useMemo(() => createChangePasswordSchema(t), [t]);

  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    changeMutation.mutate(values, {
      onSuccess: () => form.reset(),
      onError: (error) => {
        if (!applyServerValidationErrors(error, form.setError)) {
          form.setError("root", {
            type: "server",
            message: getUserFriendlyErrorMessage(error, lang),
          });
        }
      },
    });
  });

  const { errors } = form.formState;
  const rootError = errors.root?.message;
  const isPasswordNotSet =
    isAppError(changeMutation.error) &&
    changeMutation.error.apiCode === "PASSWORD_NOT_SET";

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {rootError ? (
        <Alert variant="destructive">
          <AlertDescription>
            {rootError}
            {isPasswordNotSet ? (
              <Link
                href={setPasswordHref(email)}
                className="ms-1 font-medium underline"
              >
                {t("account.setPasswordBtn")}
              </Link>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <PasswordField
        id="change-current-password"
        label={t("account.currentPassword")}
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...form.register("currentPassword")}
      />
      <PasswordField
        id="change-new-password"
        label={t("auth.newPassword")}
        autoComplete="new-password"
        placeholder={t("auth.passwordPlaceholder")}
        error={errors.newPassword?.message}
        {...form.register("newPassword")}
      />
      <PasswordField
        id="change-confirm-password"
        label={t("auth.confirmPassword")}
        autoComplete="new-password"
        placeholder={t("auth.confirmPlaceholder")}
        error={errors.confirmPassword?.message}
        {...form.register("confirmPassword")}
      />

      <Button
        type="submit"
        className="w-full sm:w-auto"
        disabled={changeMutation.isPending}
      >
        {changeMutation.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <KeyRound className="size-4" />
        )}
        {changeMutation.isPending
          ? t("auth.savingPassword")
          : t("account.changePasswordBtn")}
      </Button>
    </form>
  );
}

export function PasswordSettingsCard({
  email,
  hasPassword,
}: PasswordSettingsCardProps) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("account.passwordTitle")}</CardTitle>
        <CardDescription>
          {hasPassword
            ? t("account.changePasswordDesc")
            : t("account.setPasswordDesc")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {hasPassword ? (
          <ChangePasswordForm email={email} />
        ) : (
          <Link
            href={setPasswordHref(email)}
            className={buttonVariants({ className: "w-full sm:w-auto" })}
          >
            <KeyRound className="size-4" />
            {t("account.setPasswordBtn")}
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
