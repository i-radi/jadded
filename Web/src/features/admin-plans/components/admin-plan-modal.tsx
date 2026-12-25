"use client";

import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, X } from "lucide-react";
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
  createPlanSchema,
  STARTER_PLAN_CODE,
  toPlanFormValues,
  toPlanPayload,
  type PlanFormValues,
} from "@/features/admin-plans/schemas/plan-schemas";
import type {
  AdminPlan,
  UpdatePlanPayload,
} from "@/features/admin-plans/types";

interface AdminPlanModalProps {
  plan: AdminPlan;
  isPending: boolean;
  onClose: () => void;
  /** Resolves on success; rejects with the API error (rendered in the dialog). */
  onSubmitPayload: (payload: UpdatePlanPayload) => Promise<void>;
}

type NumericField =
  | "listingDurationDays"
  | "monthlyPriceEgp"
  | "priorityWeight"
  | "featuredBoostsPerMonth";

export function AdminPlanModal({
  plan,
  isPending,
  onClose,
  onSubmitPayload,
}: AdminPlanModalProps) {
  const { lang, t } = useI18n();
  const isStarter = plan.code === STARTER_PLAN_CODE;
  const schema = useMemo(
    () => createPlanSchema(t, { isStarter }),
    [isStarter, t]
  );

  const form = useForm<PlanFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toPlanFormValues(plan),
  });
  const unlimited = useWatch({
    control: form.control,
    name: "unlimitedListings",
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    try {
      await onSubmitPayload(toPlanPayload(values));
      onClose();
    } catch (error) {
      const mapped = applyServerValidationErrors(error, form.setError);
      if (!mapped) {
        form.setError("root", {
          type: "server",
          message: getUserFriendlyErrorMessage(error, lang),
        });
      }
    }
  });

  const numericFields: {
    name: NumericField;
    label: string;
    min: number;
    step: string;
  }[] = [
    {
      name: "listingDurationDays",
      label: t("adminPlans.durationDays"),
      min: 1,
      step: "1",
    },
    {
      name: "monthlyPriceEgp",
      label: t("adminPlans.monthlyPrice"),
      min: 0,
      step: "0.01",
    },
    {
      name: "priorityWeight",
      label: t("adminPlans.priorityWeight"),
      min: 0,
      step: "1",
    },
    {
      name: "featuredBoostsPerMonth",
      label: t("adminPlans.boostsPerMonth"),
      min: 0,
      step: "1",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-plan-modal-title"
    >
      <Card className="max-h-full w-full max-w-lg overflow-y-auto border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle id="admin-plan-modal-title">
              {t("adminPlans.editTitle")}
            </CardTitle>
            <CardDescription dir="ltr" className="text-start font-mono">
              {plan.code}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={isPending}
            aria-label={t("common.close")}
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        <form onSubmit={onSubmit} noValidate>
          <CardContent className="space-y-4 text-start">
            {errors.root?.message ? (
              <Alert variant="destructive">
                <AlertDescription>{errors.root.message}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="plan-name-ar">{t("adminPlans.nameAr")}</Label>
                <Input
                  id="plan-name-ar"
                  dir="rtl"
                  aria-invalid={!!errors.nameAr}
                  {...form.register("nameAr")}
                />
                {errors.nameAr ? (
                  <p className="text-start text-xs text-destructive">
                    {errors.nameAr.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="plan-name-en">{t("adminPlans.nameEn")}</Label>
                <Input
                  id="plan-name-en"
                  dir="ltr"
                  aria-invalid={!!errors.nameEn}
                  {...form.register("nameEn")}
                />
                {errors.nameEn ? (
                  <p className="text-start text-xs text-destructive">
                    {errors.nameEn.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="plan-max-listings">
                {t("adminPlans.maxListings")}
              </Label>
              <Input
                id="plan-max-listings"
                type="number"
                inputMode="numeric"
                min={1}
                step="1"
                dir="ltr"
                disabled={unlimited}
                aria-invalid={!!errors.maxActiveListings}
                {...form.register("maxActiveListings")}
              />
              <label className="flex cursor-pointer items-center gap-2 text-sm max-md:min-h-11">
                <input
                  type="checkbox"
                  className="size-4 rounded border-input accent-primary"
                  {...form.register("unlimitedListings")}
                />
                <span>{t("adminPlans.unlimitedToggle")}</span>
              </label>
              {errors.maxActiveListings ? (
                <p className="text-start text-xs text-destructive">
                  {errors.maxActiveListings.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {numericFields.map((field) => {
                const error = errors[field.name]?.message;
                const id = `plan-${field.name}`;
                return (
                  <div key={field.name} className="space-y-2">
                    <Label htmlFor={id}>{field.label}</Label>
                    <Input
                      id={id}
                      type="number"
                      inputMode="decimal"
                      min={field.min}
                      step={field.step}
                      dir="ltr"
                      aria-invalid={!!error}
                      {...form.register(field.name, { valueAsNumber: true })}
                    />
                    {error ? (
                      <p className="text-start text-xs text-destructive">
                        {error}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="space-y-1">
              <label className="flex cursor-pointer items-center gap-2 text-sm max-md:min-h-11">
                <input
                  type="checkbox"
                  className="size-4 rounded border-input accent-primary"
                  {...form.register("isActive")}
                />
                <span>{t("adminPlans.isActive")}</span>
              </label>
              {errors.isActive ? (
                <p className="text-start text-xs text-destructive">
                  {errors.isActive.message}
                </p>
              ) : null}
            </div>
          </CardContent>

          <CardFooter className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={onClose}
            >
              {t("account.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {isPending ? t("common.saving") : t("common.save")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
