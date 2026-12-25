"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2 } from "lucide-react";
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
  useCurrentUser,
  useUpdateProfile,
} from "@/features/auth/hooks/use-auth";
import { MerchantSwitchDialog } from "@/features/auth/components/merchant-switch-dialog";
import {
  createCompleteProfileSchema,
  type CompleteProfileFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { useI18n } from "@/hooks/use-i18n";

interface CompleteProfileFormProps {
  redirectTo?: string;
}

export function CompleteProfileForm({
  redirectTo = "/",
}: CompleteProfileFormProps) {
  const router = useRouter();
  const { data: currentUser } = useCurrentUser();
  const updateProfileMutation = useUpdateProfile(redirectTo);
  const { lang, t } = useI18n();
  const schema = useMemo(() => createCompleteProfileSchema(t), [t]);

  const form = useForm<CompleteProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: currentUser?.fullName ?? "",
      phoneNumber: currentUser?.phoneNumber ?? "",
      accountType: currentUser?.accountType ?? "Individual",
      showroomName: currentUser?.showroomName ?? "",
    },
  });

  useEffect(() => {
    if (!currentUser) return;
    if (!form.getValues("fullName") && currentUser.fullName) {
      form.setValue("fullName", currentUser.fullName);
    }
    if (!form.getValues("phoneNumber") && currentUser.phoneNumber) {
      form.setValue("phoneNumber", currentUser.phoneNumber);
    }
    if (currentUser.accountType) {
      form.setValue("accountType", currentUser.accountType);
    }
    if (!form.getValues("showroomName") && currentUser.showroomName) {
      form.setValue("showroomName", currentUser.showroomName);
    }
  }, [currentUser, form]);

  const accountType = useWatch({
    control: form.control,
    name: "accountType",
  });

  // Held back until the individual accepts what becoming a merchant means.
  const [pendingSwitch, setPendingSwitch] =
    useState<CompleteProfileFormValues | null>(null);

  const save = (values: CompleteProfileFormValues) => {
    form.clearErrors("root");
    updateProfileMutation.mutate(values, {
      onError: (error) => {
        if (isAppError(error) && error.apiCode === "PHONE_ALREADY_IN_USE") {
          form.setError(
            "phoneNumber",
            { type: "server", message: getUserFriendlyErrorMessage(error, lang) },
            { shouldFocus: true }
          );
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
  };

  const onSubmit = form.handleSubmit((values) => {
    if (
      values.accountType === "Merchant" &&
      currentUser?.accountType !== "Merchant"
    ) {
      setPendingSwitch(values);
      return;
    }
    save(values);
  });

  const rootError = form.formState.errors.root?.message;

  return (
    <Card className="w-full max-w-md border-border shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-2xl font-bold">
          {t("auth.completeProfileTitle")}
        </CardTitle>
        <CardDescription>{t("auth.completeProfileSubtitle")}</CardDescription>
      </CardHeader>

      <form onSubmit={onSubmit} noValidate>
        <CardContent className="space-y-4">
          {rootError ? (
            <Alert variant="destructive">
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="profile-name">{t("auth.fullName")}</Label>
            <Input
              id="profile-name"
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
            <Label htmlFor="profile-phone">{t("auth.phone")}</Label>
            <Input
              id="profile-phone"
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
                // A merchant cannot go back to being an individual.
                disabled={currentUser?.accountType === "Merchant"}
                onClick={() => form.setValue("accountType", "Individual")}
                className={`rounded-md border px-3 py-2 max-md:min-h-11 text-start text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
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
              <Label htmlFor="profile-showroom">{t("auth.showroomName")}</Label>
              <Input
                id="profile-showroom"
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
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button
            type="submit"
            className="w-full"
            disabled={updateProfileMutation.isPending}
          >
            {updateProfileMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            {updateProfileMutation.isPending
              ? t("auth.savingProfile")
              : t("auth.completeProfileBtn")}
          </Button>

          <Button
            type="button"
            variant="ghost"
            className="w-full text-muted-foreground"
            disabled={updateProfileMutation.isPending}
            onClick={() => router.push("/")}
          >
            {t("auth.skipForNow")}
          </Button>
        </CardFooter>
      </form>

      {pendingSwitch ? (
        <MerchantSwitchDialog
          onCancel={() => setPendingSwitch(null)}
          onConfirm={() => {
            setPendingSwitch(null);
            save(pendingSwitch);
          }}
        />
      ) : null}
    </Card>
  );
}
