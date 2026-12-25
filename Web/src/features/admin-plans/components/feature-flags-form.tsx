"use client";

import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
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
import { Select } from "@/components/ui/select";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import {
  useAdminPlans,
  useFeatureFlags,
  useUpdateFeatureFlags,
} from "@/features/admin-plans/hooks/use-admin-plans";
import {
  createFeatureFlagsSchema,
  STARTER_PLAN_CODE,
  toFeatureFlagsFormValues,
  toFeatureFlagsPayload,
  type FeatureFlagsFormValues,
} from "@/features/admin-plans/schemas/plan-schemas";
import type { AdminPlan, FeatureFlags } from "@/features/admin-plans/types";

const FREE_MODE_NUMBER_FIELDS = [
  { name: "freeLimitIndividual", labelKey: "adminPlans.freeLimitIndividual", max: 100 },
  { name: "freeLimitMerchant", labelKey: "adminPlans.freeLimitMerchant", max: 100 },
  { name: "freeDurationDays", labelKey: "adminPlans.freeDurationDays", max: 365 },
] as const;

const VIDEO_FIELDS = [
  { name: "videoMaxSeconds", labelKey: "video.maxSecondsLabel", min: 5, max: 60 },
  { name: "videoMaxMb", labelKey: "video.maxMbLabel", min: 1, max: 25 },
] as const;

const MOBILE_FIELDS = [
  { name: "minVersionIos", labelKey: "adminPlans.minVersionIos" },
  { name: "minVersionAndroid", labelKey: "adminPlans.minVersionAndroid" },
  { name: "storeUrlIos", labelKey: "adminPlans.storeUrlIos" },
  { name: "storeUrlAndroid", labelKey: "adminPlans.storeUrlAndroid" },
] as const;

function FlagsFormBody({
  flags,
  plans,
}: {
  flags: FeatureFlags;
  plans: AdminPlan[];
}) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createFeatureFlagsSchema(t), [t]);
  const updateMutation = useUpdateFeatureFlags();

  const form = useForm<FeatureFlagsFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFeatureFlagsFormValues(flags),
  });
  const promoEnabled = useWatch({
    control: form.control,
    name: "launchPromoEnabled",
  });
  const errors = form.formState.errors;

  // The promo plan must be an active, non-starter plan. Keep the saved value
  // selectable even if that plan was deactivated later.
  const promoPlanOptions = plans.filter(
    (plan) =>
      plan.code !== STARTER_PLAN_CODE &&
      (plan.isActive || plan.code === flags.launchPromoPlanCode)
  );

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    updateMutation.mutate(toFeatureFlagsPayload(values), {
      onSuccess: () => form.reset(values),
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

  return (
    <form onSubmit={onSubmit} noValidate>
      <CardContent className="space-y-5 text-start">
        {errors.root?.message ? (
          <Alert variant="destructive">
            <AlertDescription>{errors.root.message}</AlertDescription>
          </Alert>
        ) : null}

        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium max-md:min-h-11">
          <input
            type="checkbox"
            className="size-4 rounded border-input accent-primary"
            {...form.register("launchPromoEnabled")}
          />
          <span>{t("adminPlans.promoEnabled")}</span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="flags-promo-plan">{t("adminPlans.promoPlan")}</Label>
            <Select
              id="flags-promo-plan"
              aria-invalid={!!errors.launchPromoPlanCode}
              {...form.register("launchPromoPlanCode")}
            >
              <option value="">{t("adminPlans.promoPlanPlaceholder")}</option>
              {promoPlanOptions.map((plan) => (
                <option key={plan.id} value={plan.code}>
                  {lang === "ar" ? plan.nameAr : plan.nameEn}
                  {plan.isActive ? "" : ` (${t("adminPlans.inactive")})`}
                </option>
              ))}
            </Select>
            {errors.launchPromoPlanCode ? (
              <p className="text-start text-xs text-destructive">
                {errors.launchPromoPlanCode.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="flags-promo-ends">{t("adminPlans.promoEndsAt")}</Label>
            <Input
              id="flags-promo-ends"
              type="datetime-local"
              dir="ltr"
              disabled={!promoEnabled}
              aria-invalid={!!errors.launchPromoEndsAt}
              {...form.register("launchPromoEndsAt")}
            />
            <p className="text-xs text-muted-foreground">
              {t("adminPlans.promoEndsAtHint")}
            </p>
            {errors.launchPromoEndsAt ? (
              <p className="text-start text-xs text-destructive">
                {errors.launchPromoEndsAt.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="flags-boost-price">
              {t("adminPlans.singleBoostPrice")}
            </Label>
            <Input
              id="flags-boost-price"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              dir="ltr"
              aria-invalid={!!errors.singleBoostPriceEgp}
              {...form.register("singleBoostPriceEgp", { valueAsNumber: true })}
            />
            {errors.singleBoostPriceEgp ? (
              <p className="text-start text-xs text-destructive">
                {errors.singleBoostPriceEgp.message}
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1 rounded-lg border border-border bg-muted/20 p-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium max-md:min-h-11">
            <input
              type="checkbox"
              className="size-4 rounded border-input accent-primary"
              {...form.register("requireWhatsAppOtpOnFirstListing")}
            />
            <span>{t("adminPlans.requireOtp")}</span>
          </label>
          <p className="text-xs text-muted-foreground">
            {t("adminPlans.requireOtpHint")}
          </p>
        </div>

        <fieldset className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
          <legend className="px-1 text-sm font-semibold">
            {t("adminPlans.freeModeTitle")}
          </legend>
          <div className="space-y-1">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium max-md:min-h-11">
              <input
                type="checkbox"
                className="size-4 rounded border-input accent-primary"
                {...form.register("paidPlansEnabled")}
              />
              <span>{t("adminPlans.paidPlansEnabled")}</span>
            </label>
            <p className="text-xs text-muted-foreground">
              {t("adminPlans.paidPlansEnabledHint")}
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium max-md:min-h-11">
            <input
              type="checkbox"
              className="size-4 rounded border-input accent-primary"
              {...form.register("individualsOnlyDefault")}
            />
            <span>{t("adminPlans.individualsOnlyDefault")}</span>
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            {FREE_MODE_NUMBER_FIELDS.map(({ name, labelKey, max }) => (
              <div key={name} className="space-y-2">
                <Label htmlFor={`flags-${name}`}>{t(labelKey)}</Label>
                <Input
                  id={`flags-${name}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={max}
                  step={1}
                  dir="ltr"
                  aria-invalid={!!errors[name]}
                  {...form.register(name, { valueAsNumber: true })}
                />
                {errors[name] ? (
                  <p className="text-start text-xs text-destructive">
                    {errors[name].message}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
          <legend className="px-1 text-sm font-semibold">
            {t("video.settingsTitle")}
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {VIDEO_FIELDS.map(({ name, labelKey, min, max }) => (
              <div key={name} className="space-y-2">
                <Label htmlFor={`flags-${name}`}>{t(labelKey)}</Label>
                <Input
                  id={`flags-${name}`}
                  type="number"
                  inputMode="numeric"
                  min={min}
                  max={max}
                  step={1}
                  dir="ltr"
                  aria-invalid={!!errors[name]}
                  {...form.register(name, { valueAsNumber: true })}
                />
                {errors[name] ? (
                  <p className="text-start text-xs text-destructive">
                    {errors[name].message}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
          <legend className="px-1 text-sm font-semibold">
            {t("adminPlans.mobileTitle")}
          </legend>
          <p className="text-xs text-muted-foreground">
            {t("adminPlans.mobileHint")}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {MOBILE_FIELDS.map(({ name, labelKey }) => (
              <div key={name} className="space-y-2">
                <Label htmlFor={`flags-${name}`}>{t(labelKey)}</Label>
                <Input
                  id={`flags-${name}`}
                  dir="ltr"
                  aria-invalid={!!errors[name]}
                  {...form.register(name)}
                />
                {errors[name] ? (
                  <p className="text-start text-xs text-destructive">
                    {errors[name].message}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </fieldset>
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

export function FeatureFlagsForm() {
  const { lang, t } = useI18n();
  const flagsQuery = useFeatureFlags();
  const plansQuery = useAdminPlans();

  const isLoading = flagsQuery.isLoading || plansQuery.isLoading;
  const loadError = flagsQuery.error ?? plansQuery.error;

  return (
    <Card className="border-border">
      <CardHeader className="text-start">
        <CardTitle className="text-lg">{t("adminPlans.flagsTitle")}</CardTitle>
        <CardDescription>{t("adminPlans.flagsDesc")}</CardDescription>
      </CardHeader>

      {isLoading ? (
        <CardContent>
          <div className="h-40 animate-pulse rounded-lg bg-muted/40" />
        </CardContent>
      ) : !flagsQuery.data || !plansQuery.data ? (
        <CardContent>
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {t("adminPlans.flagsLoadError")}{" "}
                {loadError ? getUserFriendlyErrorMessage(loadError, lang) : null}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void flagsQuery.refetch();
                  void plansQuery.refetch();
                }}
              >
                {t("subscription.retryPaymentCta")}
              </Button>
            </AlertDescription>
          </Alert>
        </CardContent>
      ) : (
        <FlagsFormBody flags={flagsQuery.data} plans={plansQuery.data} />
      )}
    </Card>
  );
}
