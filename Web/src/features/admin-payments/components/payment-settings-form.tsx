"use client";

import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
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
import { useI18n } from "@/hooks/use-i18n";
import {
  usePaymentSettings,
  useUpdatePaymentSettings,
} from "@/features/admin-payments/hooks/use-admin-payments";
import {
  createPaymentSettingsSchema,
  type PaymentSettingsFormValues,
} from "@/features/admin-payments/schemas/payment-schemas";
import type { PaymentSettings } from "@/features/admin-payments/types";

type SettingsField = keyof PaymentSettingsFormValues;

function SettingsFormBody({ settings }: { settings: PaymentSettings }) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createPaymentSettingsSchema(t), [t]);
  const updateMutation = useUpdatePaymentSettings();

  const form = useForm<PaymentSettingsFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      instaPayAddress: settings.instaPayAddress ?? "",
      instaPayBeneficiary: settings.instaPayBeneficiary ?? "",
      vodafoneCashNumber: settings.vodafoneCashNumber ?? "",
      manualReviewSlaTextAr: settings.manualReviewSlaTextAr ?? "",
      manualReviewSlaTextEn: settings.manualReviewSlaTextEn ?? "",
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    updateMutation.mutate(values, {
      onSuccess: (saved) => form.reset(saved),
      onError: (error) => {
        const mapped = applyServerValidationErrors(error, form.setError);
        if (!mapped) {
          form.setError("root", {
            type: "server",
            message: getUserFriendlyErrorMessage(error, lang),
          });
        }
      },
    });
  });

  const fields: { name: SettingsField; label: string; dir: "ltr" | "rtl" | "auto" }[] =
    [
      {
        name: "instaPayAddress",
        label: t("adminPayments.instaPayAddress"),
        dir: "ltr",
      },
      {
        name: "instaPayBeneficiary",
        label: t("adminPayments.instaPayBeneficiary"),
        dir: "auto",
      },
      {
        name: "vodafoneCashNumber",
        label: t("adminPayments.vodafoneCashNumber"),
        dir: "ltr",
      },
      {
        name: "manualReviewSlaTextAr",
        label: t("adminPayments.slaAr"),
        dir: "rtl",
      },
      {
        name: "manualReviewSlaTextEn",
        label: t("adminPayments.slaEn"),
        dir: "ltr",
      },
    ];

  const rootError = form.formState.errors.root?.message;

  return (
    <form onSubmit={onSubmit} noValidate>
      <CardContent className="space-y-4 text-start">
        {rootError ? (
          <Alert variant="destructive">
            <AlertDescription>{rootError}</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => {
            const error = form.formState.errors[field.name]?.message;
            const id = `payment-settings-${field.name}`;
            return (
              <div key={field.name} className="space-y-2">
                <Label htmlFor={id}>{field.label}</Label>
                <Input
                  id={id}
                  dir={field.dir}
                  autoComplete="off"
                  aria-invalid={!!error}
                  {...form.register(field.name)}
                />
                {error ? (
                  <p className="text-start text-xs text-destructive">{error}</p>
                ) : null}
              </div>
            );
          })}
        </div>
      </CardContent>

      <CardFooter className="flex justify-end">
        <Button type="submit" disabled={updateMutation.isPending}>
          {updateMutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          {updateMutation.isPending ? t("common.saving") : t("common.save")}
        </Button>
      </CardFooter>
    </form>
  );
}

export function PaymentSettingsForm() {
  const { lang, t } = useI18n();
  const { data, isLoading, isError, error, refetch } = usePaymentSettings();

  return (
    <Card className="border-border">
      <CardHeader className="text-start">
        <CardTitle className="text-lg">
          {t("adminPayments.settingsTitle")}
        </CardTitle>
        <CardDescription>{t("adminPayments.settingsDesc")}</CardDescription>
      </CardHeader>

      {isLoading ? (
        <CardContent>
          <div className="h-40 animate-pulse rounded-lg bg-muted/40" />
        </CardContent>
      ) : isError || !data ? (
        <CardContent>
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {t("adminPayments.settingsLoadError")}{" "}
                {error ? getUserFriendlyErrorMessage(error, lang) : null}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => refetch()}
              >
                {t("subscription.retryPaymentCta")}
              </Button>
            </AlertDescription>
          </Alert>
        </CardContent>
      ) : (
        <SettingsFormBody settings={data} />
      )}
    </Card>
  );
}
