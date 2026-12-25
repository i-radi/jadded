"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Info, Loader2, Tag } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { useI18n } from "@/hooks/use-i18n";
import { ListingReasonAlert } from "@/features/listings/components/listing-reason-alert";
import { PhotoDropzone } from "@/features/listings/components/photo-dropzone";
import { VideoField } from "@/features/listings/components/video-field";
import {
  useCreateListing,
  useListingActiveGeo,
  useListingCategories,
  useSellerQuota,
} from "@/features/listings/hooks/use-listings";
import {
  createListingSchema,
  type ListingFormValues,
} from "@/features/listings/schemas/listing-schema";
import { isQuotaExhausted as isQuotaFull } from "@/features/listings/utils/seller-utils";
import { resolveVideoForm } from "@/features/listings/utils/video-form";
import type {
  CategoryAttributeField,
  CategoryOption,
  CreateListingPayload,
  ListingCondition,
  ListingDetail,
  ListingPhotoItem,
} from "@/features/listings/types";

interface ListingFormProps {
  mode?: "create" | "edit";
  initialListing?: ListingDetail | null;
  isSubmittingEdit?: boolean;
  onSubmitEdit?: (
    payload: CreateListingPayload,
    resubmitAfterSave?: boolean
  ) => Promise<void>;
  /**
   * Renders the WhatsApp phone-verification dialog (composed by the page so
   * this feature stays independent). Shown when creating a listing returns
   * PHONE_VERIFICATION_REQUIRED; `onVerified` retries the submit.
   */
  renderPhoneVerification?: (controls: {
    onVerified: () => void;
    onClose: () => void;
  }) => ReactNode;
}

const CONDITION_CARDS: {
  value: ListingCondition;
  titleKey:
    | "listings.condNewSealed"
    | "listings.condLikeNew"
    | "listings.condUsedGood"
    | "listings.condNeedsMaintenance";
  descKey:
    | "listings.condNewSealedDesc"
    | "listings.condLikeNewDesc"
    | "listings.condUsedGoodDesc"
    | "listings.condNeedsMaintenanceDesc";
}[] = [
  {
    value: "NewSealed",
    titleKey: "listings.condNewSealed",
    descKey: "listings.condNewSealedDesc",
  },
  {
    value: "LikeNew",
    titleKey: "listings.condLikeNew",
    descKey: "listings.condLikeNewDesc",
  },
  {
    value: "UsedGood",
    titleKey: "listings.condUsedGood",
    descKey: "listings.condUsedGoodDesc",
  },
  {
    value: "NeedsMaintenance",
    titleKey: "listings.condNeedsMaintenance",
    descKey: "listings.condNeedsMaintenanceDesc",
  },
];

function parseCategoryFields(schemaJson?: string): CategoryAttributeField[] {
  if (!schemaJson) return [];
  try {
    const parsed = JSON.parse(schemaJson) as { fields?: unknown };
    if (Array.isArray(parsed.fields)) {
      return parsed.fields as CategoryAttributeField[];
    }
    return [];
  } catch {
    return [];
  }
}

function parseInitialAttributes(
  attributesJson?: string
): Record<string, string | number | boolean> {
  if (!attributesJson) return {};
  try {
    const parsed = JSON.parse(attributesJson) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string | number | boolean>;
    }
    return {};
  } catch {
    return {};
  }
}

const SELECT_CLASSES =
  "flex h-10 w-full max-md:min-h-11 rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

export function ListingForm({
  mode = "create",
  initialListing = null,
  isSubmittingEdit = false,
  onSubmitEdit,
  renderPhoneVerification,
}: ListingFormProps) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createListingSchema(t), [t]);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID()
  );
  const [requiresPhoneVerification, setRequiresPhoneVerification] =
    useState(false);
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);

  const { data: quota } = useSellerQuota();
  const { data: categories = [] } = useListingCategories();
  const { data: activeGeo = [] } = useListingActiveGeo();
  const createMutation = useCreateListing();

  const [photos, setPhotos] = useState<ListingPhotoItem[]>(
    () => initialListing?.photos ?? []
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isPreparingPhotos, setIsPreparingPhotos] = useState(false);
  /** `undefined` = leave the saved video as it is. */
  const [videoId, setVideoId] = useState<string | null | undefined>(undefined);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [requiresPhoneCompletion, setRequiresPhoneCompletion] = useState(false);
  const [attributesMap, setAttributesMap] = useState<
    Record<string, string | number | boolean>
  >(() => parseInitialAttributes(initialListing?.attributesJson));

  const rootCategories = useMemo(() => {
    const roots = categories.filter((c) => !c.parentId);
    return roots.length > 0 ? roots : categories;
  }, [categories]);

  const initialParentId = useMemo(() => {
    if (!initialListing?.categoryId) return "";
    for (const root of rootCategories) {
      if (root.id === initialListing.categoryId) return root.id;
      if (root.subcategories?.some((ch) => ch.id === initialListing.categoryId)) {
        return root.id;
      }
    }
    const flatMatch = categories.find(
      (c) => c.id === initialListing.categoryId
    );
    return flatMatch?.parentId ?? "";
  }, [categories, initialListing, rootCategories]);

  const [selectedParentCatId, setSelectedParentCatId] = useState<string>(
    () => initialParentId
  );
  const [selectedGovId, setSelectedGovId] = useState<string>(
    () => initialListing?.governorateId ?? ""
  );

  const form = useForm<ListingFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      categoryId: initialListing?.categoryId ?? "",
      districtId: initialListing?.districtId ?? "",
      title: initialListing?.title ?? "",
      description: initialListing?.description ?? "",
      priceEgp: initialListing?.priceEgp ?? 0,
      isNegotiable: initialListing?.isNegotiable ?? true,
      hasDelivery: initialListing?.hasDelivery ?? false,
      condition: initialListing?.condition ?? "UsedGood",
      defectDescription: initialListing?.defectDescription ?? "",
    },
  });

  const watchedCategoryId = useWatch({
    control: form.control,
    name: "categoryId",
  });
  const watchedCondition = useWatch({
    control: form.control,
    name: "condition",
  });

  const effectiveParentId = selectedParentCatId || initialParentId;

  const childCategories: CategoryOption[] = useMemo(() => {
    if (!effectiveParentId) return [];
    const parent = rootCategories.find((c) => c.id === effectiveParentId);
    if (parent?.subcategories && parent.subcategories.length > 0) {
      return parent.subcategories;
    }
    return categories.filter((c) => c.parentId === effectiveParentId);
  }, [categories, effectiveParentId, rootCategories]);

  const selectedLeafCategory = useMemo(() => {
    if (!watchedCategoryId) return null;
    for (const root of rootCategories) {
      if (root.id === watchedCategoryId) return root;
      const child = root.subcategories?.find((c) => c.id === watchedCategoryId);
      if (child) return child;
    }
    return categories.find((c) => c.id === watchedCategoryId) ?? null;
  }, [categories, rootCategories, watchedCategoryId]);

  const dynamicFields = useMemo(
    () => parseCategoryFields(selectedLeafCategory?.attributeSchemaJson),
    [selectedLeafCategory?.attributeSchemaJson]
  );

  const hasSavedVideo = initialListing?.hasVideo === true;
  const video = resolveVideoForm({
    videoId,
    mode,
    hasSavedVideo,
    category: selectedLeafCategory,
    savedCategoryId: initialListing?.categoryId,
  });

  const effectiveGovId =
    selectedGovId || initialListing?.governorateId || activeGeo[0]?.id || "";

  const availableDistricts = useMemo(() => {
    const gov = activeGeo.find((g) => g.id === effectiveGovId);
    return (gov?.districts ?? []).filter((d) => d.isActive);
  }, [activeGeo, effectiveGovId]);

  const isQuotaExhausted = mode === "create" && isQuotaFull(quota);
  const isBusy = createMutation.isPending || isSubmittingEdit;
  const canResubmitEdit =
    mode === "edit" && initialListing?.canResubmit === true;
  // The API refuses edits for final rejections and for listings under review.
  const isEditLocked =
    mode === "edit" &&
    (initialListing?.status === "SuspendedByReports" ||
      (initialListing?.status === "Rejected" && !canResubmitEdit));
  const isEditApproved =
    mode === "edit" && initialListing?.status === "Approved";

  const submitListing = async (
    values: ListingFormValues,
    resubmitAfterSave = false,
    idempotencyKeyOverride?: string
  ) => {
    form.clearErrors("root");
    setPhotoError(null);
    setRequiresPhoneCompletion(false);
    setRequiresPhoneVerification(false);

    if (isUploadingVideo) return;

    if (photos.length < 3) {
      setPhotoError(t("err.listingMinPhotosRequired"));
      return;
    }

    const payload: CreateListingPayload = {
      categoryId: values.categoryId,
      districtId: values.districtId,
      title: values.title.trim(),
      description: values.description.trim(),
      priceEgp: values.priceEgp,
      isNegotiable: values.isNegotiable,
      hasDelivery: values.hasDelivery,
      condition: values.condition,
      defectDescription:
        values.condition === "NeedsMaintenance"
          ? values.defectDescription?.trim() || null
          : null,
      attributesJson: JSON.stringify(attributesMap),
      photos,
      ...video.payload,
    };

    try {
      if (mode === "edit" && onSubmitEdit) {
        await onSubmitEdit(payload, resubmitAfterSave);
      } else {
        await createMutation.mutateAsync({
          payload,
          idempotencyKey: idempotencyKeyOverride ?? idempotencyKey,
        });
      }
    } catch (error) {
      if (isAppError(error) && error.apiCode === "PROFILE_PHONE_REQUIRED") {
        setRequiresPhoneCompletion(true);
      }
      if (isAppError(error) && error.apiCode === "VIDEO_NOT_FOUND") {
        // Forget the dead upload; the changed payload needs a new idempotency key.
        setVideoId(undefined);
        setIdempotencyKey(crypto.randomUUID());
      }
      if (
        isAppError(error) &&
        error.apiCode === "PHONE_VERIFICATION_REQUIRED"
      ) {
        setRequiresPhoneVerification(true);
        // Open the WhatsApp OTP dialog; the submit is retried on success.
        setPhoneDialogOpen(Boolean(renderPhoneVerification));
      }
      const mapped = applyServerValidationErrors(error, form.setError);
      if (!mapped) {
        form.setError("root", {
          type: "server",
          message:
            isAppError(error) &&
            error.apiCode === "LISTING_QUOTA_EXCEEDED" &&
            typeof quota?.maxActiveListings === "number"
              ? t("listings.quotaReachedLimit").replace(
                  "{max}",
                  String(quota.maxActiveListings)
                )
              : getUserFriendlyErrorMessage(error, lang),
        });
      }
    }
  };

  const onSubmit = form.handleSubmit((values) => submitListing(values, false));
  const onSaveAndResubmit = form.handleSubmit((values) =>
    submitListing(values, true)
  );

  const handlePhoneVerified = () => {
    setPhoneDialogOpen(false);
    // The first attempt was rejected, so retry (re-validating the current
    // form values) under a fresh idempotency key.
    const retryKey = crypto.randomUUID();
    setIdempotencyKey(retryKey);
    void form.handleSubmit((values) =>
      submitListing(values, false, retryKey)
    )();
  };

  const rootError = form.formState.errors.root?.message;

  return (
    <div className="space-y-6">
      {mode === "create" && quota ? (
        <Alert variant={isQuotaExhausted ? "destructive" : "default"}>
          <Info className="size-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {t("listings.quotaBanner")
                .replace("{active}", String(quota.activeListingsCount))
                .replace(
                  "{max}",
                  quota.maxActiveListings === null
                    ? t("common.unlimited")
                    : String(quota.maxActiveListings)
                )}
            </span>
            {isQuotaExhausted ? (
              <span className="font-medium">
                {quota.maxActiveListings === null
                  ? t("listings.quotaReached")
                  : t("listings.quotaReachedLimit").replace(
                      "{max}",
                      String(quota.maxActiveListings)
                    )}
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card className="border-border shadow-sm">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Tag className="size-5 text-primary" />
            <CardTitle className="text-2xl font-bold">
              {mode === "edit"
                ? t("listings.editPageTitle")
                : t("listings.sellPageTitle")}
            </CardTitle>
          </div>
          <CardDescription>{t("listings.sellPageSubtitle")}</CardDescription>
        </CardHeader>

        <form onSubmit={onSubmit} noValidate>
          <CardContent className="space-y-6">
            {isEditApproved ? (
              <Alert>
                <Info className="size-4" />
                <AlertDescription>
                  {t("listings.approvedEditNotice")}
                </AlertDescription>
              </Alert>
            ) : null}

            {mode === "edit" && initialListing ? (
              <ListingReasonAlert listing={initialListing} />
            ) : null}

            {rootError ? (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                  <span>{rootError}</span>
                  {requiresPhoneCompletion ? (
                    <Link
                      href="/complete-profile?redirect=/sell"
                      className={buttonVariants({ size: "sm", variant: "outline" })}
                    >
                      {t("listings.completeProfileCta")}
                    </Link>
                  ) : null}
                  {requiresPhoneVerification && renderPhoneVerification ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setPhoneDialogOpen(true)}
                    >
                      {t("account.verifyPhoneBtn")}
                    </Button>
                  ) : null}
                </AlertDescription>
              </Alert>
            ) : null}

            {/* Category & Geo */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="listing-parent-cat">
                  {t("listings.parentCategoryLabel")}
                </Label>
                <select
                  id="listing-parent-cat"
                  className={SELECT_CLASSES}
                  value={effectiveParentId}
                  onChange={(e) => {
                    const nextParent = e.target.value;
                    setSelectedParentCatId(nextParent);
                    form.setValue("categoryId", "");
                    setAttributesMap({});
                  }}
                >
                  <option value="">
                    {t("listings.selectCategoryPlaceholder")}
                  </option>
                  {rootCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {lang === "ar" ? cat.nameAr : cat.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="listing-subcat">
                  {t("listings.subcategoryLabel")}
                </Label>
                <select
                  id="listing-subcat"
                  className={SELECT_CLASSES}
                  aria-invalid={!!form.formState.errors.categoryId}
                  {...form.register("categoryId")}
                >
                  <option value="">
                    {t("listings.selectCategoryPlaceholder")}
                  </option>
                  {childCategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {lang === "ar" ? sub.nameAr : sub.nameEn}
                    </option>
                  ))}
                </select>
                {form.formState.errors.categoryId ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.categoryId.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="listing-gov">
                  {t("listings.governorateLabel")}
                </Label>
                <select
                  id="listing-gov"
                  className={SELECT_CLASSES}
                  value={effectiveGovId}
                  onChange={(e) => {
                    setSelectedGovId(e.target.value);
                    form.setValue("districtId", "");
                  }}
                >
                  {activeGeo.map((gov) => (
                    <option key={gov.id} value={gov.id}>
                      {lang === "ar" ? gov.nameAr : gov.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="listing-district">
                  {t("listings.districtLabel")}
                </Label>
                <select
                  id="listing-district"
                  className={SELECT_CLASSES}
                  aria-invalid={!!form.formState.errors.districtId}
                  {...form.register("districtId")}
                >
                  <option value="">
                    {t("listings.selectDistrictPlaceholder")}
                  </option>
                  {availableDistricts.map((dist) => (
                    <option key={dist.id} value={dist.id}>
                      {lang === "ar" ? dist.nameAr : dist.nameEn}
                    </option>
                  ))}
                </select>
                {form.formState.errors.districtId ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.districtId.message}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Title & Description */}
            <div className="space-y-2">
              <Label htmlFor="listing-title">{t("listings.titleLabel")}</Label>
              <Input
                id="listing-title"
                placeholder={t("listings.titlePlaceholder")}
                aria-invalid={!!form.formState.errors.title}
                {...form.register("title")}
              />
              {form.formState.errors.title ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.title.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="listing-desc">
                {t("listings.descriptionLabel")}
              </Label>
              <textarea
                id="listing-desc"
                rows={4}
                placeholder={t("listings.descriptionPlaceholder")}
                aria-invalid={!!form.formState.errors.description}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register("description")}
              />
              {form.formState.errors.description ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.description.message}
                </p>
              ) : null}
            </div>

            {/* Dynamic Category Attributes */}
            {dynamicFields.length > 0 ? (
              <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                <p className="text-sm font-semibold text-foreground">
                  {t("listings.attributesTitle")}
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {dynamicFields.map((field) => {
                    const label =
                      lang === "ar" ? field.labelAr : field.labelEn;
                    const currentVal = attributesMap[field.key];
                    if (field.type === "boolean") {
                      return (
                        <div
                          key={field.key}
                          className="flex items-center gap-2 pt-2"
                        >
                          <input
                            id={`attr-${field.key}`}
                            type="checkbox"
                            className="size-4 rounded border-input accent-primary"
                            checked={Boolean(currentVal)}
                            onChange={(e) =>
                              setAttributesMap((prev) => ({
                                ...prev,
                                [field.key]: e.target.checked,
                              }))
                            }
                          />
                          <Label
                            htmlFor={`attr-${field.key}`}
                            className="cursor-pointer max-md:flex max-md:min-h-11 max-md:items-center"
                          >
                            {label}
                          </Label>
                        </div>
                      );
                    }
                    if (field.type === "select" && field.options) {
                      return (
                        <div key={field.key} className="space-y-1.5">
                          <Label htmlFor={`attr-${field.key}`}>{label}</Label>
                          <select
                            id={`attr-${field.key}`}
                            className={SELECT_CLASSES}
                            value={String(currentVal ?? "")}
                            onChange={(e) =>
                              setAttributesMap((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                          >
                            <option value="">—</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    }
                    return (
                      <div key={field.key} className="space-y-1.5">
                        <Label htmlFor={`attr-${field.key}`}>{label}</Label>
                        <Input
                          id={`attr-${field.key}`}
                          type={field.type === "number" ? "number" : "text"}
                          dir={field.type === "number" ? "ltr" : undefined}
                          value={
                            currentVal === undefined ? "" : String(currentVal)
                          }
                          onChange={(e) =>
                            setAttributesMap((prev) => ({
                              ...prev,
                              [field.key]:
                                field.type === "number"
                                  ? Number(e.target.value)
                                  : e.target.value,
                            }))
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Structured Condition Card */}
            <div className="space-y-3">
              <Label>{t("listings.conditionLabel")}</Label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {CONDITION_CARDS.map((card) => {
                  const selected = watchedCondition === card.value;
                  return (
                    <button
                      key={card.value}
                      type="button"
                      onClick={() => form.setValue("condition", card.value)}
                      className={`rounded-lg border p-3 text-start transition-colors ${
                        selected
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-card text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {t(card.titleKey)}
                        </span>
                        {selected ? (
                          <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                            ✓
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t(card.descKey)}
                      </p>
                    </button>
                  );
                })}
              </div>

              {watchedCondition === "NeedsMaintenance" ? (
                <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                  <Label htmlFor="listing-defect">
                    {t("listings.defectLabel")}
                  </Label>
                  <textarea
                    id="listing-defect"
                    rows={3}
                    placeholder={t("listings.defectPlaceholder")}
                    aria-invalid={!!form.formState.errors.defectDescription}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("defectDescription")}
                  />
                  {form.formState.errors.defectDescription ? (
                    <p className="text-start text-xs text-destructive">
                      {form.formState.errors.defectDescription.message}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Price & Negotiable */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="listing-price">
                  {t("listings.priceLabel")}
                </Label>
                <Input
                  id="listing-price"
                  type="number"
                  min={1}
                  dir="ltr"
                  aria-invalid={!!form.formState.errors.priceEgp}
                  {...form.register("priceEgp", { valueAsNumber: true })}
                />
                {selectedLeafCategory &&
                selectedLeafCategory.minAllowedPriceEgp > 0 ? (
                  <p className="text-start text-xs text-muted-foreground">
                    {t("listings.priceFloorHint").replace(
                      "{min}",
                      String(selectedLeafCategory.minAllowedPriceEgp)
                    )}
                  </p>
                ) : null}
                {watchedCondition === "NeedsMaintenance" ? (
                  <p className="text-start text-xs text-muted-foreground">
                    {t("listings.maintenanceFloorHint")}
                  </p>
                ) : null}
                {form.formState.errors.priceEgp ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.priceEgp.message}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col justify-center gap-3 pt-6">
                <div className="flex items-center gap-2">
                  <input
                    id="listing-negotiable"
                    type="checkbox"
                    className="size-4 rounded border-input accent-primary"
                    {...form.register("isNegotiable")}
                  />
                  <Label htmlFor="listing-negotiable" className="cursor-pointer max-md:flex max-md:min-h-11 max-md:items-center">
                    {t("listings.negotiableLabel")}
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="listing-has-delivery"
                    type="checkbox"
                    className="size-4 rounded border-input accent-primary"
                    {...form.register("hasDelivery")}
                  />
                  <Label htmlFor="listing-has-delivery" className="cursor-pointer max-md:flex max-md:min-h-11 max-md:items-center">
                    {t("listings.hasDeliveryLabel")}
                  </Label>
                </div>
              </div>
            </div>

            {/* Photos */}
            <div className="space-y-2">
              <Label>{t("listings.photosLabel")}</Label>
              <PhotoDropzone
                value={photos}
                onChange={(next) => {
                  setPhotos(next);
                  setPhotoError(null);
                }}
                minPhotos={3}
                maxPhotos={8}
                disabled={isBusy}
                onBusyChange={setIsPreparingPhotos}
                error={photoError ?? undefined}
              />
            </div>

            {initialListing?.videoRemovedReason && videoId === undefined ? (
              <Alert variant="warning">
                <AlertDescription className="opacity-100">
                  {t("video.removedByAdmin").replace(
                    "{reason}",
                    initialListing.videoRemovedReason
                  )}
                </AlertDescription>
              </Alert>
            ) : null}
            {video.clears ? (
              <Alert variant="warning">
                <AlertDescription className="opacity-100">
                  {t("video.categoryCleared")}
                </AlertDescription>
              </Alert>
            ) : null}
            <VideoField
              value={videoId}
              onChange={setVideoId}
              savedListingId={hasSavedVideo ? initialListing.id : null}
              title={initialListing?.title ?? t("video.badge")}
              canUpload={video.canUpload}
              hidden={!video.visible}
              disabled={isBusy || isEditLocked}
              onBusyChange={setIsUploadingVideo}
            />
          </CardContent>

          <CardFooter className="flex flex-wrap justify-end gap-3 border-t border-border pt-6">
            <Button
              type="submit"
              variant={canResubmitEdit ? "outline" : "default"}
              disabled={
                isBusy ||
                isPreparingPhotos ||
                isUploadingVideo ||
                isQuotaExhausted ||
                isEditLocked
              }
              className="w-full sm:w-auto"
            >
              {isBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {isBusy
                ? t("listings.submitting")
                : mode === "edit"
                  ? t("listings.saveChangesBtn")
                  : t("listings.submitBtn")}
            </Button>

            {canResubmitEdit ? (
              <Button
                type="button"
                disabled={isBusy || isPreparingPhotos || isUploadingVideo}
                onClick={() => void onSaveAndResubmit()}
                className="w-full sm:w-auto"
              >
                {isBusy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                {t("listings.saveAndResubmitBtn")}
              </Button>
            ) : null}
          </CardFooter>
        </form>
      </Card>

      {phoneDialogOpen && renderPhoneVerification
        ? renderPhoneVerification({
            onVerified: handlePhoneVerified,
            onClose: () => setPhoneDialogOpen(false),
          })
        : null}
    </div>
  );
}
