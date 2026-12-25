"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OtpCodeInput } from "@/features/auth/components/otp-code-input";
import { PasswordField } from "@/features/auth/components/password-field";
import {
  useForgotPassword,
  useResetPassword,
} from "@/features/auth/hooks/use-auth";
import { useResendCooldown } from "@/features/auth/hooks/use-resend-cooldown";
import {
  createResetPasswordSchema,
  type ResetPasswordFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { isAppError } from "@/lib/errors/app-error";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";

interface ResetPasswordFormProps {
  initialEmail?: string;
  initialCooldownSeconds?: number;
  /** A signed-in social-only user setting a first password. */
  isSettingPassword?: boolean;
}

export function ResetPasswordForm({
  initialEmail = "",
  initialCooldownSeconds = 0,
  isSettingPassword = false,
}: ResetPasswordFormProps) {
  const resetMutation = useResetPassword();
  const resendMutation = useForgotPassword();
  const { lang, t } = useI18n();
  const schema = useMemo(() => createResetPasswordSchema(t), [t]);
  const [cooldownSeconds, setCooldownSeconds] = useResendCooldown(
    initialCooldownSeconds
  );

  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: initialEmail,
      code: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const watchedEmail = useWatch({ control: form.control, name: "email" });

  const showError = (error: unknown) => {
    form.setError("root", {
      type: "server",
      message: getUserFriendlyErrorMessage(error, lang),
    });
  };

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    resetMutation.mutate(values, {
      onError: (error) => {
        if (!applyServerValidationErrors(error, form.setError)) {
          showError(error);
        }
      },
    });
  });

  const handleResend = async () => {
    form.clearErrors("root");
    if (!(await form.trigger("email"))) return;

    resendMutation.mutate(form.getValues("email").trim(), {
      onSuccess: (data) => {
        toast.success(t("auth.resetCodeSentNeutral"));
        setCooldownSeconds(
          data?.cooldownSeconds > 0 ? data.cooldownSeconds : 60
        );
      },
      onError: (error) => {
        if (isAppError(error) && error.code === "RATE_LIMITED") {
          setCooldownSeconds(error.retryAfterSeconds || 60);
        }
        showError(error);
      },
    });
  };

  const { errors } = form.formState;
  const rootError = errors.root?.message;

  return (
    <Card className="w-full max-w-md border-border shadow-sm">
      <CardHeader className="space-y-1.5">
        <div className="flex items-center gap-2">
          <KeyRound className="size-6 shrink-0 text-primary" />
          <CardTitle className="text-2xl font-bold">
            {t("auth.resetTitle")}
          </CardTitle>
        </div>
        <CardDescription>{t("auth.resetSubtitle")}</CardDescription>
      </CardHeader>

      <form onSubmit={onSubmit} noValidate>
        <CardContent className="space-y-4">
          {rootError ? (
            <Alert variant="destructive">
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}

          {initialEmail ? (
            <div className="rounded-md border border-border bg-muted/50 px-3 py-2 text-start text-xs text-muted-foreground">
              {t("auth.resetCodeSentNeutral")}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="reset-email">{t("auth.email")}</Label>
            <Input
              id="reset-email"
              type="email"
              autoComplete="email"
              dir="ltr"
              placeholder={t("auth.emailPlaceholder")}
              aria-invalid={!!errors.email}
              {...form.register("email")}
            />
            {errors.email ? (
              <p className="text-start text-xs text-destructive">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="reset-code">{t("auth.otpCode")}</Label>
            <OtpCodeInput
              id="reset-code"
              placeholder={t("auth.otpPlaceholder")}
              aria-invalid={!!errors.code}
              {...form.register("code")}
            />
            {errors.code ? (
              <p className="text-start text-xs text-destructive">
                {errors.code.message}
              </p>
            ) : null}
          </div>

          <PasswordField
            id="reset-new-password"
            label={t("auth.newPassword")}
            autoComplete="new-password"
            placeholder={t("auth.passwordPlaceholder")}
            error={errors.newPassword?.message}
            {...form.register("newPassword")}
          />
          <PasswordField
            id="reset-confirm-password"
            label={t("auth.confirmPassword")}
            autoComplete="new-password"
            placeholder={t("auth.confirmPlaceholder")}
            error={errors.confirmPassword?.message}
            {...form.register("confirmPassword")}
          />
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={resetMutation.isPending}>
            {resetMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            {resetMutation.isPending
              ? t("auth.savingPassword")
              : t("auth.resetBtn")}
          </Button>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={
              cooldownSeconds > 0 ||
              resendMutation.isPending ||
              !watchedEmail?.trim()
            }
            onClick={handleResend}
          >
            {resendMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            {resendMutation.isPending
              ? t("auth.resendingCode")
              : cooldownSeconds > 0
                ? t("auth.resendCountdown").replace(
                    "{seconds}",
                    String(cooldownSeconds)
                  )
                : t("auth.resendCode")}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            <Link
              href={isSettingPassword ? "/account" : "/login"}
              className="font-medium text-primary underline-offset-4 hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center"
            >
              {isSettingPassword ? t("account.pageTitle") : t("auth.backToLogin")}
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
