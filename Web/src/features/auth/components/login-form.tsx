"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, LogIn } from "lucide-react";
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
import { isAppError } from "@/lib/errors/app-error";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { useLogin } from "@/features/auth/hooks/use-auth";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import {
  createLoginSchema,
  type LoginFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { useI18n } from "@/hooks/use-i18n";

interface LoginFormProps {
  redirectTo?: string;
}

export function LoginForm({ redirectTo = "/" }: LoginFormProps) {
  const router = useRouter();
  const loginMutation = useLogin(redirectTo);
  const { lang, t } = useI18n();
  const schema = useMemo(() => createLoginSchema(t), [t]);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    loginMutation.mutate(values, {
      onError: (error) => {
        if (
          isAppError(error) &&
          error.apiCode === "EMAIL_VERIFICATION_REQUIRED"
        ) {
          toast.info(t("toast.emailVerificationRequired"));
          const params = new URLSearchParams({ email: values.email.trim() });
          if (redirectTo && redirectTo !== "/") {
            params.set("redirect", redirectTo);
          }
          router.push(`/verify-email?${params.toString()}`);
          return;
        }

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

  const rootError = form.formState.errors.root?.message;

  return (
    <Card className="w-full max-w-md border-border shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-2xl font-bold">{t("auth.loginTitle")}</CardTitle>
        <CardDescription>{t("auth.loginSubtitle")}</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="space-y-4">
          {rootError ? (
            <Alert variant="destructive">
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}

          <GoogleSignInButton
            mode="login"
            redirectTo={redirectTo}
            onError={(message) =>
              form.setError("root", { type: "server", message })
            }
          />

          <div className="space-y-2">
            <Label htmlFor="login-email">{t("auth.email")}</Label>
            <Input
              id="login-email"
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
            <Label htmlFor="login-password">{t("auth.password")}</Label>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              dir="ltr"
              placeholder="••••••••"
              aria-invalid={!!form.formState.errors.password}
              {...form.register("password")}
            />
            {form.formState.errors.password ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.password.message}
              </p>
            ) : null}
            <p className="text-end text-sm">
              <Link
                href="/forgot-password"
                className="inline-block py-1 font-medium text-primary underline-offset-4 hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center"
              >
                {t("auth.forgotPasswordLink")}
              </Link>
            </p>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-4">
          <Button
            type="submit"
            className="w-full"
            disabled={loginMutation.isPending}
          >
            {loginMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <LogIn className="size-4" />
            )}
            {loginMutation.isPending ? t("auth.signingIn") : t("auth.loginTitle")}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {t("auth.noAccount")}{" "}
            <Link
              href="/register"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("auth.createAccountBtn")}
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
