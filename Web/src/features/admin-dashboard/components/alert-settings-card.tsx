"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Save } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import {
  useAlertSettings,
  useUpdateAlertSettings,
} from "@/features/admin-dashboard/hooks/use-admin-dashboard";
import type { AlertSettings } from "@/features/admin-dashboard/types";

const HOUR_FIELDS = [
  { name: "pendingListingHours", label: "adminDashboard.pendingListingHours" },
  { name: "pendingReportHours", label: "adminDashboard.pendingReportHours" },
  { name: "pendingProofHours", label: "adminDashboard.pendingProofHours" },
  {
    name: "digestMinIntervalHours",
    label: "adminDashboard.digestMinIntervalHours",
  },
] as const;

/** Whole hours, 1 to 168 (the API's range). */
export function isValidHours(value: string): boolean {
  const hours = Number(value);
  return Number.isInteger(hours) && hours >= 1 && hours <= 168;
}

function AlertSettingsForm({ settings }: { settings: AlertSettings }) {
  const { lang, t } = useI18n();
  const mutation = useUpdateAlertSettings();
  const [enabled, setEnabled] = useState(settings.digestEnabled);
  const [hours, setHours] = useState(() => ({
    pendingListingHours: String(settings.pendingListingHours),
    pendingReportHours: String(settings.pendingReportHours),
    pendingProofHours: String(settings.pendingProofHours),
    digestMinIntervalHours: String(settings.digestMinIntervalHours),
  }));

  const invalid = HOUR_FIELDS.some((field) => !isValidHours(hours[field.name]));

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (invalid) return;
    mutation.mutate({
      digestEnabled: enabled,
      pendingListingHours: Number(hours.pendingListingHours),
      pendingReportHours: Number(hours.pendingReportHours),
      pendingProofHours: Number(hours.pendingProofHours),
      digestMinIntervalHours: Number(hours.digestMinIntervalHours),
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {mutation.isError ? (
        <Alert variant="destructive">
          <AlertDescription>
            {getUserFriendlyErrorMessage(mutation.error, lang)}
          </AlertDescription>
        </Alert>
      ) : null}
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <Checkbox
          className="size-5"
          checked={enabled}
          onCheckedChange={setEnabled}
        />
        <span>{t("adminDashboard.digestEnabled")}</span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        {HOUR_FIELDS.map((field) => {
          const bad = !isValidHours(hours[field.name]);
          return (
            <div key={field.name} className="space-y-1.5">
              <Label htmlFor={`alerts-${field.name}`}>{t(field.label)}</Label>
              <Input
                id={`alerts-${field.name}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={168}
                dir="ltr"
                className="h-11"
                aria-invalid={bad}
                value={hours[field.name]}
                onChange={(event) =>
                  setHours({ ...hours, [field.name]: event.target.value })
                }
              />
              {bad ? (
                <p className="text-xs text-destructive">
                  {t("adminDashboard.hoursRange")}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <Button
        type="submit"
        className="min-h-11"
        disabled={invalid || mutation.isPending}
      >
        {mutation.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Save className="size-4" />
        )}
        {mutation.isPending ? t("common.saving") : t("common.save")}
      </Button>
    </form>
  );
}

export function AlertSettingsCard() {
  const { t } = useI18n();
  const { data, isLoading, isError, refetch } = useAlertSettings();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          {t("adminDashboard.alertsTitle")}
        </CardTitle>
        <CardDescription>{t("adminDashboard.alertsDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="text-start">
        {isLoading ? (
          <div className="h-32 animate-pulse rounded-lg bg-muted/40" />
        ) : isError || !data ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{t("adminDashboard.alertsLoadError")}</span>
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                {t("adminModeration.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <AlertSettingsForm settings={data} />
        )}
      </CardContent>
    </Card>
  );
}
