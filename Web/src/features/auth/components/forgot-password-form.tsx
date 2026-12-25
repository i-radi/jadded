"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2, Send } from "lucide-react";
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
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { useForgotPassword } from "@/features/auth/hooks/use-auth";
import {
  createForgotPasswordSchema,
  type ForgotPasswordFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { useI18n } from "@/hooks/use-i18n";

interface ForgotPasswordFormProps {
  initialEmail?: string;
  /** A signed-in social-only user setting a first password. */
  isSettingPassword?: boolean;
}

export function ForgotPasswordForm({
  initialEmail = "",
  isSettingPassword = false,
}: ForgotPasswordFormProps) {
  const router = useRouter();
  const forgotMutation = useForgotPassword();
  const { lang, t } = useI18n();
  const schema = useMemo(() => createForgotPasswordSchema(t), [t]);

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: initialEmail },
  });

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    const email = values.email.trim();
    forgotMutation.mutate(email, {
      onSuccess: (data) => {
        // Same wording whether or not the account exists.
        toast.success(t("auth.resetCodeSentNeutral"));
        const params = new URLSearchParams({ email });
        if (data?.cooldownSeconds > 0) {
          params.set("cooldown", String(data.cooldownSeconds));
        }
        if (isSettingPassword) {
          params.set("intent", "set-password");
        }
        router.push(`/reset-password?${params.toString()}`);
      },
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

  const rootError = form.formState.errors.root?.message;

  return (
    <Card className="w-full max-w-md border-border shadow-sm">
      <CardHeader className="space-y-1.5">
        <div className="flex items-center gap-2">
          <KeyRound className="size-6 shrink-0 text-primary" />
          <CardTitle className="text-2xl font-bold">
            {t("auth.forgotTitle")}
          </CardTitle>
        </div>
        <CardDescription>{t("auth.forgotSubtitle")}</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="space-y-4">
          {rootError ? (
            <Alert variant="destructive">
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="forgot-email">{t("auth.email")}</Label>
            <Input
              id="forgot-email"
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
        </CardContent>

        <CardFooter className="flex flex-col gap-4">
          <Button type="submit" className="w-full" disabled={forgotMutation.isPending}>
            {forgotMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4 rtl:rotate-180" />
            )}
            {forgotMutation.isPending
              ? t("auth.resendingCode")
              : t("auth.sendCodeBtn")}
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
