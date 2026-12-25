"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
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
import { isAppError } from "@/lib/errors/app-error";
import { useI18n } from "@/hooks/use-i18n";
import {
  createDistrictSchema,
  suggestDistrictSlug,
  type DistrictFormValues,
} from "@/features/admin-geo/schemas/district-schema";
import type {
  AdminDistrict,
  DistrictFormPayload,
} from "@/features/admin-geo/types";

interface AdminDistrictModalProps {
  /** Null/undefined creates a new district. */
  district?: AdminDistrict | null;
  defaultDisplayOrder: number;
  isPending: boolean;
  onClose: () => void;
  onSubmitPayload: (payload: DistrictFormPayload) => Promise<void>;
}

type FieldName = keyof DistrictFormValues;

export function AdminDistrictModal({
  district,
  defaultDisplayOrder,
  isPending,
  onClose,
  onSubmitPayload,
}: AdminDistrictModalProps) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createDistrictSchema(t), [t]);
  const isEdit = Boolean(district);
  // An existing slug is never overwritten; a manual edit stops the suggestion.
  const [slugEdited, setSlugEdited] = useState(isEdit);

  const form = useForm<DistrictFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      nameAr: district?.nameAr ?? "",
      nameEn: district?.nameEn ?? "",
      slug: district?.slug ?? "",
      latitude: district?.latitude,
      longitude: district?.longitude,
      displayOrder: district?.displayOrder ?? defaultDisplayOrder,
      isActive: district?.isActive ?? true,
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    try {
      await onSubmitPayload(values);
      onClose();
    } catch (error) {
      const apiCode = isAppError(error) ? error.apiCode : undefined;
      const message = getUserFriendlyErrorMessage(error, lang);

      if (apiCode === "DISTRICT_SLUG_DUPLICATE") {
        form.setError("slug", { type: "server", message });
        return;
      }
      if (apiCode === "DISTRICT_COORDINATES_INVALID") {
        form.setError("latitude", { type: "server", message });
        form.setError("longitude", { type: "server", message });
        return;
      }

      // Field errors for something this form does not render must not vanish.
      const knownFields = Object.keys(values);
      const allMapped =
        applyServerValidationErrors(error, form.setError) &&
        isAppError(error) &&
        Object.keys(error.fieldErrors ?? {}).every((field) =>
          knownFields.includes(field)
        );
      if (!allMapped) {
        form.setError("root", { type: "server", message });
      }
    }
  });

  const { errors } = form.formState;

  const fieldError = (field: FieldName) =>
    errors[field] ? (
      <p
        id={`district-${field}-error`}
        className="text-start text-xs text-destructive"
      >
        {errors[field]?.message}
      </p>
    ) : null;

  const fieldA11y = (field: FieldName) => ({
    id: `district-${field}`,
    "aria-invalid": !!errors[field],
    "aria-describedby": errors[field] ? `district-${field}-error` : undefined,
  });

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="district-modal-title"
    >
      <Card className="my-auto w-full max-w-lg border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <CardTitle id="district-modal-title" className="text-xl font-bold">
            {isEdit
              ? t("adminGeo.editDistrictTitle")
              : t("adminGeo.createDistrictTitle")}
          </CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("account.cancel")}
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        <form onSubmit={onSubmit} noValidate>
          <CardContent className="space-y-4">
            {errors.root?.message ? (
              <Alert variant="destructive">
                <AlertDescription>{errors.root.message}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="district-nameAr">
                  {t("adminGeo.nameArLabel")}
                </Label>
                <Input
                  dir="rtl"
                  {...fieldA11y("nameAr")}
                  {...form.register("nameAr")}
                />
                {fieldError("nameAr")}
              </div>
              <div className="space-y-2">
                <Label htmlFor="district-nameEn">
                  {t("adminGeo.nameEnLabel")}
                </Label>
                <Input
                  dir="ltr"
                  {...fieldA11y("nameEn")}
                  {...form.register("nameEn", {
                    onChange: (event) => {
                      if (slugEdited) return;
                      form.setValue(
                        "slug",
                        suggestDistrictSlug(String(event.target.value)),
                        { shouldValidate: form.formState.isSubmitted }
                      );
                    },
                  })}
                />
                {fieldError("nameEn")}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="district-slug">{t("adminGeo.slugLabel")}</Label>
              <Input
                dir="ltr"
                {...fieldA11y("slug")}
                {...form.register("slug", {
                  onChange: () => {
                    setSlugEdited(true);
                  },
                })}
              />
              {fieldError("slug")}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="district-latitude">
                  {t("adminGeo.latitudeLabel")}
                </Label>
                <Input
                  type="number"
                  step="any"
                  dir="ltr"
                  {...fieldA11y("latitude")}
                  {...form.register("latitude", { valueAsNumber: true })}
                />
                {fieldError("latitude")}
              </div>
              <div className="space-y-2">
                <Label htmlFor="district-longitude">
                  {t("adminGeo.longitudeLabel")}
                </Label>
                <Input
                  type="number"
                  step="any"
                  dir="ltr"
                  {...fieldA11y("longitude")}
                  {...form.register("longitude", { valueAsNumber: true })}
                />
                {fieldError("longitude")}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="district-displayOrder">
                {t("adminGeo.displayOrderLabel")}
              </Label>
              <Input
                type="number"
                min={0}
                max={9999}
                dir="ltr"
                {...fieldA11y("displayOrder")}
                {...form.register("displayOrder", { valueAsNumber: true })}
              />
              {fieldError("displayOrder")}
            </div>

            <div className="flex items-center gap-2">
              <input
                id="district-isActive"
                type="checkbox"
                className="size-4 rounded border-input accent-primary"
                {...form.register("isActive")}
              />
              <Label htmlFor="district-isActive" className="cursor-pointer max-md:flex max-md:min-h-11 max-md:min-w-11 max-md:items-center">
                {t("adminGeo.activeLabel")}
              </Label>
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
              {isPending ? t("adminGeo.saving") : t("adminGeo.saveBtn")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
