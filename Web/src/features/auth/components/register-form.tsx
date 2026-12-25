"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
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
import { useRegister } from "@/features/auth/hooks/use-auth";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { TermsNotice } from "@/features/auth/components/terms-notice";
import {
  createRegisterSchema,
  type RegisterFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { useI18n } from "@/hooks/use-i18n";

export function RegisterForm() {
  const registerMutation = useRegister();
  const { lang, t } = useI18n();
  const schema = useMemo(() => createRegisterSchema(t), [t]);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: "",
      email: "",
      phoneNumber: "",
      accountType: "Individual",
      showroomName: "",
      password: "",
      confirmPassword: "",
    },
  });

  const accountType = useWatch({
    control: form.control,
    name: "accountType",
  });

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    registerMutation.mutate(values, {
      onError: (error) => {
        if (isAppError(error) && error.apiCode === "PHONE_ALREADY_IN_USE") {
          form.setError(
            "phoneNumber",
            { type: "server", message: getUserFriendlyErrorMessage(error, lang) },
            { shouldFocus: true }
          );
          return;
        }
        // The terms version is not a form field, so it must land at the top.
        const isTermsError =
          isAppError(error) && error.apiCode?.startsWith("TERMS_");
        const mappedToFields =
          !isTermsError && applyServerValidationErrors(error, form.setError);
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
        <CardTitle className="text-2xl font-bold">{t("auth.registerTitle")}</CardTitle>
        <CardDescription>{t("auth.registerSubtitle")}</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="space-y-4">
          {rootError ? (
            <Alert variant="destructive">
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}

          <GoogleSignInButton
            mode="register"
            onError={(message) =>
              form.setError("root", { type: "server", message })
            }
          />

          <div className="space-y-2">
            <Label htmlFor="register-name">{t("auth.fullName")}</Label>
            <Input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder={t("auth.fullNamePlaceholder")}
              aria-invalid={!!form.formState.errors.fullName}
              {...form.register("fullName")}
            />
            {form.formState.errors.fullName ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.fullName.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-email">{t("auth.email")}</Label>
            <Input
              id="register-email"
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
            <Label htmlFor="register-phone">{t("auth.phone")}</Label>
            <Input
              id="register-phone"
              type="tel"
              autoComplete="tel"
              dir="ltr"
              placeholder={t("auth.phonePlaceholder")}
              aria-invalid={!!form.formState.errors.phoneNumber}
              {...form.register("phoneNumber")}
            />
            {form.formState.errors.phoneNumber ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.phoneNumber.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label>{t("auth.accountType")}</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => form.setValue("accountType", "Individual")}
                className={`rounded-md border px-3 py-2 max-md:min-h-11 text-start text-xs font-medium transition-colors ${
                  accountType === "Individual"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                {t("auth.individual")}
              </button>
              <button
                type="button"
                onClick={() => form.setValue("accountType", "Merchant")}
                className={`rounded-md border px-3 py-2 max-md:min-h-11 text-start text-xs font-medium transition-colors ${
                  accountType === "Merchant"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                {t("auth.merchant")}
              </button>
            </div>
          </div>

          {accountType === "Merchant" ? (
            <div className="space-y-2">
              <p className="text-start text-xs text-muted-foreground">
                {t("accountSwitch.registerNote")}
              </p>
              <Label htmlFor="register-showroom">{t("auth.showroomName")}</Label>
              <Input
                id="register-showroom"
                type="text"
                placeholder={t("auth.showroomPlaceholder")}
                aria-invalid={!!form.formState.errors.showroomName}
                {...form.register("showroomName")}
              />
              {form.formState.errors.showroomName ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.showroomName.message}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="register-password">{t("auth.password")}</Label>
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              dir="ltr"
              placeholder={t("auth.passwordPlaceholder")}
              aria-invalid={!!form.formState.errors.password}
              {...form.register("password")}
            />
            {form.formState.errors.password ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.password.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-confirm-password">
              {t("auth.confirmPassword")}
            </Label>
            <Input
              id="register-confirm-password"
              type="password"
              autoComplete="new-password"
              dir="ltr"
              placeholder={t("auth.confirmPlaceholder")}
              aria-invalid={!!form.formState.errors.confirmPassword}
              {...form.register("confirmPassword")}
            />
            {form.formState.errors.confirmPassword ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.confirmPassword.message}
              </p>
            ) : null}
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-4">
          <Button
            type="submit"
            className="w-full"
            disabled={registerMutation.isPending}
          >
            {registerMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <UserPlus className="size-4" />
            )}
            {registerMutation.isPending
              ? t("auth.creatingAccount")
              : t("auth.createAccountBtn")}
          </Button>
          <TermsNotice />
          <p className="text-center text-sm text-muted-foreground">
            {t("auth.hasAccount")}{" "}
            <Link
              href="/login"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("nav.signIn")}
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
