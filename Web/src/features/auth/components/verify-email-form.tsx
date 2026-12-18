"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, MailCheck, RefreshCw } from "lucide-react";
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
import { isAppError } from "@/lib/errors/app-error";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import {
  useResendEmailOtp,
  useVerifyEmailOtp,
} from "@/features/auth/hooks/use-auth";
import {
  createVerifyEmailSchema,
  type VerifyEmailFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { useI18n } from "@/hooks/use-i18n";

interface VerifyEmailFormProps {
  initialEmail?: string;
  initialCooldownSeconds?: number;
  redirectTo?: string;
}

export function VerifyEmailForm({
  initialEmail = "",
  initialCooldownSeconds = 0,
  redirectTo = "/",
}: VerifyEmailFormProps) {
  const verifyMutation = useVerifyEmailOtp(redirectTo);
  const resendMutation = useResendEmailOtp();
  const { lang, t } = useI18n();
  const schema = useMemo(() => createVerifyEmailSchema(t), [t]);

  const [cooldownSeconds, setCooldownSeconds] = useState(() =>
    Math.max(0, initialCooldownSeconds)
  );

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const form = useForm<VerifyEmailFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: initialEmail,
      code: "",
    },
  });

  const watchedEmail = useWatch({
    control: form.control,
    name: "email",
  });

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    verifyMutation.mutate(values, {
      onError: (error) => {
        const mappedToFields = applyServerValidationErrors(error, form.setError);
        if (!mappedToFields) {
          form.setError("root", {
            type: "server",
            message: getUserFriendlyErrorMessage(error, lang),
          });
        }
      },
    });
  });

  const handleResend = async () => {
    form.clearErrors("root");
    const emailValid = await form.trigger("email");
    if (!emailValid) return;

    const email = form.getValues("email").trim();
    resendMutation.mutate(email, {
      onSuccess: (data) => {
        setCooldownSeconds(
          typeof data?.cooldownSeconds === "number" && data.cooldownSeconds > 0
            ? data.cooldownSeconds
            : 60
        );
      },
      onError: (error) => {
        if (
          isAppError(error) &&
          (error.apiCode === "OTP_RATE_LIMITED" || error.code === "RATE_LIMITED")
        ) {
          setCooldownSeconds(
            error.retryAfterSeconds && error.retryAfterSeconds > 0
              ? error.retryAfterSeconds
              : 60
          );
        }
        form.setError("root", {
          type: "server",
          message: getUserFriendlyErrorMessage(error, lang),
        });
      },
    });
  };

  const rootError = form.formState.errors.root?.message;
  const codeRegister = form.register("code");

  return (
    <Card className="w-full max-w-md border-border shadow-sm">
      <CardHeader className="space-y-1.5">
        <div className="flex items-center gap-2">
          <MailCheck className="size-6 text-primary" />
          <CardTitle className="text-2xl font-bold">
            {t("auth.verifyEmailTitle")}
          </CardTitle>
        </div>
        <CardDescription>{t("auth.verifyEmailSubtitle")}</CardDescription>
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
              {t("auth.verifyEmailSentTo")}{" "}
              <span className="font-medium text-foreground" dir="ltr">
                {initialEmail}
              </span>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="verify-email">{t("auth.email")}</Label>
            <Input
              id="verify-email"
              type="email"
              autoComplete="email"
              dir="ltr"
              placeholder={t("auth.emailPlaceholder")}
              aria-invalid={!!form.formState.errors.email}
              {...form.register("email")}
            />
            {form.formState.errors.email ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="verify-code">{t("auth.otpCode")}</Label>
            <Input
              id="verify-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              dir="ltr"
              placeholder={t("auth.otpPlaceholder")}
              className="text-center font-mono text-lg tracking-[0.4em]"
              aria-invalid={!!form.formState.errors.code}
              {...codeRegister}
              onChange={(event) => {
                const digitsOnly = event.target.value.replace(/\D/g, "").slice(0, 6);
                event.target.value = digitsOnly;
                void codeRegister.onChange(event);
              }}
            />
            {form.formState.errors.code ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.code.message}
              </p>
            ) : null}
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button
            type="submit"
            className="w-full"
            disabled={verifyMutation.isPending}
          >
            {verifyMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            {verifyMutation.isPending ? t("auth.verifying") : t("auth.verifyBtn")}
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
              href="/login"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("auth.backToLogin")}
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
