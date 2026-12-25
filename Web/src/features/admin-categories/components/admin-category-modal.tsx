"use client";

import { useMemo } from "react";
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
import { useI18n } from "@/hooks/use-i18n";
import {
  createCategorySchema,
  type CategoryFormValues,
} from "@/features/admin-categories/schemas/category-schema";
import type {
  AdminCategory,
  CategoryFormPayload,
} from "@/features/admin-categories/types";

const DEFAULT_SCHEMA_JSON = JSON.stringify({ fields: [] }, null, 2);

const TEXTAREA_CLASSES =
  "flex min-h-[140px] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

interface AdminCategoryModalProps {
  category?: AdminCategory | null;
  rootCategories: AdminCategory[];
  isPending: boolean;
  onClose: () => void;
  onSubmitPayload: (payload: CategoryFormPayload) => Promise<void>;
}

export function AdminCategoryModal({
  category,
  rootCategories,
  isPending,
  onClose,
  onSubmitPayload,
}: AdminCategoryModalProps) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createCategorySchema(t), [t]);
  const isEdit = Boolean(category);

  const selectableParents = useMemo(
    () => rootCategories.filter((c) => c.id !== category?.id),
    [category?.id, rootCategories]
  );

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      parentId: category?.parentId ?? "",
      nameAr: category?.nameAr ?? "",
      nameEn: category?.nameEn ?? "",
      slug: category?.slug ?? "",
      icon: category?.icon ?? "",
      attributeSchemaJson:
        category?.attributeSchemaJson ?? DEFAULT_SCHEMA_JSON,
      minAllowedPriceEgp: category?.minAllowedPriceEgp ?? 0,
      autoApproveMaxPriceEgp: category?.autoApproveMaxPriceEgp ?? 0,
      forceAdminReview: category?.forceAdminReview ?? false,
      allowsVideo: category?.allowsVideo ?? false,
      displayOrder: category?.displayOrder ?? 0,
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    try {
      await onSubmitPayload({
        parentId: values.parentId?.trim() ? values.parentId.trim() : null,
        nameAr: values.nameAr.trim(),
        nameEn: values.nameEn.trim(),
        slug: values.slug.trim(),
        icon: values.icon?.trim() ? values.icon.trim() : null,
        attributeSchemaJson: values.attributeSchemaJson.trim(),
        minAllowedPriceEgp: values.minAllowedPriceEgp,
        autoApproveMaxPriceEgp: values.autoApproveMaxPriceEgp,
        forceAdminReview: values.forceAdminReview,
        allowsVideo: values.allowsVideo ?? false,
        isActive: category ? category.isActive : true,
        displayOrder: values.displayOrder,
      });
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

  const rootError = form.formState.errors.root?.message;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-modal-title"
    >
      <Card className="my-auto w-full max-w-2xl border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <CardTitle id="category-modal-title" className="text-xl font-bold">
            {isEdit
              ? t("adminCategories.editTitle")
              : t("adminCategories.createTitle")}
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
            {rootError ? (
              <Alert variant="destructive">
                <AlertDescription>{rootError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cat-name-ar">
                  {t("adminCategories.nameArLabel")}
                </Label>
                <Input
                  id="cat-name-ar"
                  aria-invalid={!!form.formState.errors.nameAr}
                  {...form.register("nameAr")}
                />
                {form.formState.errors.nameAr ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.nameAr.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="cat-name-en">
                  {t("adminCategories.nameEnLabel")}
                </Label>
                <Input
                  id="cat-name-en"
                  dir="ltr"
                  aria-invalid={!!form.formState.errors.nameEn}
                  {...form.register("nameEn")}
                />
                {form.formState.errors.nameEn ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.nameEn.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="cat-slug">
                  {t("adminCategories.slugLabel")}
                </Label>
                <Input
                  id="cat-slug"
                  dir="ltr"
                  placeholder="home-appliances"
                  aria-invalid={!!form.formState.errors.slug}
                  {...form.register("slug")}
                />
                {form.formState.errors.slug ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.slug.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="cat-parent">
                  {t("adminCategories.parentLabel")}
                </Label>
                <select
                  id="cat-parent"
                  className="flex h-10 w-full max-md:min-h-11 rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register("parentId")}
                >
                  <option value="">{t("adminCategories.noParent")}</option>
                  {selectableParents.map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {lang === "ar" ? parent.nameAr : parent.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="cat-order">
                  {t("adminCategories.displayOrderLabel")}
                </Label>
                <Input
                  id="cat-order"
                  type="number"
                  min={0}
                  dir="ltr"
                  {...form.register("displayOrder", { valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="cat-icon">
                  {t("adminCategories.iconLabel")}
                </Label>
                <Input
                  id="cat-icon"
                  dir="ltr"
                  placeholder="sofa"
                  {...form.register("icon")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cat-min-price">
                  {t("adminCategories.minPriceLabel")}
                </Label>
                <Input
                  id="cat-min-price"
                  type="number"
                  min={0}
                  dir="ltr"
                  aria-invalid={!!form.formState.errors.minAllowedPriceEgp}
                  {...form.register("minAllowedPriceEgp", {
                    valueAsNumber: true,
                  })}
                />
                {form.formState.errors.minAllowedPriceEgp ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.minAllowedPriceEgp.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="cat-auto-approve">
                  {t("adminCategories.autoApproveLabel")}
                </Label>
                <Input
                  id="cat-auto-approve"
                  type="number"
                  min={0}
                  dir="ltr"
                  aria-invalid={!!form.formState.errors.autoApproveMaxPriceEgp}
                  {...form.register("autoApproveMaxPriceEgp", {
                    valueAsNumber: true,
                  })}
                />
                <p className="text-start text-[11px] text-muted-foreground">
                  {t("adminCategories.autoApproveHint")}
                </p>
                {form.formState.errors.autoApproveMaxPriceEgp ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.autoApproveMaxPriceEgp.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="cat-force-review"
                type="checkbox"
                className="size-4 rounded border-input accent-primary"
                {...form.register("forceAdminReview")}
              />
              <Label htmlFor="cat-force-review" className="max-md:flex max-md:min-h-11 max-md:items-center cursor-pointer">
                {t("adminCategories.forceReviewLabel")}
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="cat-allows-video"
                type="checkbox"
                className="size-4 rounded border-input accent-primary"
                {...form.register("allowsVideo")}
              />
              <Label htmlFor="cat-allows-video" className="max-md:flex max-md:min-h-11 max-md:items-center cursor-pointer">
                {t("video.categoryAllows")}
              </Label>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cat-schema-json">
                {t("adminCategories.schemaJsonLabel")}
              </Label>
              <textarea
                id="cat-schema-json"
                dir="ltr"
                className={TEXTAREA_CLASSES}
                aria-invalid={!!form.formState.errors.attributeSchemaJson}
                {...form.register("attributeSchemaJson")}
              />
              {form.formState.errors.attributeSchemaJson ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.attributeSchemaJson.message}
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
              {isPending
                ? t("adminCategories.saving")
                : t("adminCategories.saveBtn")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
