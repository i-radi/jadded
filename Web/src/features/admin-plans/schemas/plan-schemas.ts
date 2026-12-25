import { z } from "zod";
import type { TranslateFn } from "@/lib/i18n";
import type {
  AdminPlan,
  FeatureFlags,
  UpdatePlanPayload,
} from "@/features/admin-plans/types";
import {
  isoToLocalInput,
  localInputToIso,
} from "@/features/admin-plans/utils/datetime-local";

export const STARTER_PLAN_CODE = "starter";

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;

export function createPlanSchema(
  t: TranslateFn,
  options: { isStarter: boolean }
) {
  const wholeNumber = (min: number) =>
    z
      .number({ error: t("val.numberInvalid") })
      .int(t("val.numberInvalid"))
      .min(min, t("val.numberMin"));

  return z
    .object({
      nameAr: z
        .string()
        .trim()
        .min(1, t("val.fieldRequired"))
        .max(100, t("val.fieldMax")),
      nameEn: z
        .string()
        .trim()
        .min(1, t("val.fieldRequired"))
        .max(100, t("val.fieldMax")),
      unlimitedListings: z.boolean(),
      /** Kept as text so it can be left empty when the plan is unlimited. */
      maxActiveListings: z.string().trim(),
      listingDurationDays: wholeNumber(1),
      monthlyPriceEgp: z
        .number({ error: t("val.numberInvalid") })
        .min(0, t("val.numberMin")),
      priorityWeight: wholeNumber(0),
      featuredBoostsPerMonth: wholeNumber(0),
      isActive: z.boolean(),
    })
    .superRefine((values, ctx) => {
      if (
        !values.unlimitedListings &&
        !POSITIVE_INT_PATTERN.test(values.maxActiveListings)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["maxActiveListings"],
          message: t("val.maxListingsMin"),
        });
      }
      // Mirrors the API's STARTER_PLAN_PROTECTED rule.
      if (options.isStarter && !values.isActive) {
        ctx.addIssue({
          code: "custom",
          path: ["isActive"],
          message: t("err.starterPlanProtected"),
        });
      }
      if (options.isStarter && values.monthlyPriceEgp > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["monthlyPriceEgp"],
          message: t("err.starterPlanProtected"),
        });
      }
    });
}

export type PlanFormValues = z.infer<ReturnType<typeof createPlanSchema>>;

export function toPlanFormValues(plan: AdminPlan): PlanFormValues {
  return {
    nameAr: plan.nameAr,
    nameEn: plan.nameEn,
    unlimitedListings: plan.maxActiveListings === null,
    maxActiveListings:
      plan.maxActiveListings === null ? "" : String(plan.maxActiveListings),
    listingDurationDays: plan.listingDurationDays,
    monthlyPriceEgp: plan.monthlyPriceEgp,
    priorityWeight: plan.priorityWeight,
    featuredBoostsPerMonth: plan.featuredBoostsPerMonth,
    isActive: plan.isActive,
  };
}

export function toPlanPayload(values: PlanFormValues): UpdatePlanPayload {
  return {
    nameAr: values.nameAr.trim(),
    nameEn: values.nameEn.trim(),
    maxActiveListings: values.unlimitedListings
      ? null
      : Number(values.maxActiveListings),
    listingDurationDays: values.listingDurationDays,
    monthlyPriceEgp: values.monthlyPriceEgp,
    priorityWeight: values.priorityWeight,
    featuredBoostsPerMonth: values.featuredBoostsPerMonth,
    isActive: values.isActive,
  };
}

const APP_VERSION_PATTERN = /^\d{1,3}(\.\d{1,3}){0,2}$/;

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export function createFeatureFlagsSchema(t: TranslateFn) {
  const version = z
    .string()
    .trim()
    .refine(
      (value) => value === "" || APP_VERSION_PATTERN.test(value),
      t("val.appVersion")
    );
  const storeUrl = z
    .string()
    .trim()
    .refine((value) => value === "" || isHttpsUrl(value), t("val.httpsUrl"));

  const rangedInt = (max: number) =>
    z
      .number({ error: t("val.numberInvalid") })
      .int(t("val.wholeNumberRange"))
      .min(1, t("val.wholeNumberRange"))
      .max(max, t("val.wholeNumberRange"));

  return z
    .object({
      launchPromoEnabled: z.boolean(),
      launchPromoPlanCode: z.string().trim(),
      /** `datetime-local` value; empty = open-ended. */
      launchPromoEndsAt: z.string().trim(),
      singleBoostPriceEgp: z
        .number({ error: t("val.numberInvalid") })
        .min(0, t("val.numberMin")),
      requireWhatsAppOtpOnFirstListing: z.boolean(),
      paidPlansEnabled: z.boolean(),
      individualsOnlyDefault: z.boolean(),
      freeLimitIndividual: rangedInt(100),
      freeLimitMerchant: rangedInt(100),
      freeDurationDays: rangedInt(365),
      videoMaxSeconds: rangedInt(60).min(5, t("val.wholeNumberRange")),
      videoMaxMb: rangedInt(25),
      minVersionIos: version,
      minVersionAndroid: version,
      storeUrlIos: storeUrl,
      storeUrlAndroid: storeUrl,
    })
    .superRefine((values, ctx) => {
      if (
        values.launchPromoEnabled &&
        (!values.launchPromoPlanCode ||
          values.launchPromoPlanCode === STARTER_PLAN_CODE)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["launchPromoPlanCode"],
          message: t("val.promoPlanRequired"),
        });
      }
      if (
        values.launchPromoEndsAt &&
        localInputToIso(values.launchPromoEndsAt) === null
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["launchPromoEndsAt"],
          message: t("val.dateInvalid"),
        });
      }
    });
}

export type FeatureFlagsFormValues = z.infer<
  ReturnType<typeof createFeatureFlagsSchema>
>;

export function toFeatureFlagsFormValues(
  flags: FeatureFlags
): FeatureFlagsFormValues {
  return {
    launchPromoEnabled: flags.launchPromoEnabled,
    launchPromoPlanCode: flags.launchPromoPlanCode ?? "",
    launchPromoEndsAt: isoToLocalInput(flags.launchPromoEndsAt),
    singleBoostPriceEgp: flags.singleBoostPriceEgp,
    requireWhatsAppOtpOnFirstListing: flags.requireWhatsAppOtpOnFirstListing,
    paidPlansEnabled: flags.paidPlansEnabled ?? false,
    individualsOnlyDefault: flags.individualsOnlyDefault ?? false,
    freeLimitIndividual: flags.freeLimitIndividual ?? 5,
    freeLimitMerchant: flags.freeLimitMerchant ?? 3,
    freeDurationDays: flags.freeDurationDays ?? 30,
    videoMaxSeconds: flags.videoMaxSeconds ?? 30,
    videoMaxMb: flags.videoMaxMb ?? 25,
    minVersionIos: flags.minVersionIos ?? "",
    minVersionAndroid: flags.minVersionAndroid ?? "",
    storeUrlIos: flags.storeUrlIos ?? "",
    storeUrlAndroid: flags.storeUrlAndroid ?? "",
  };
}

export function toFeatureFlagsPayload(
  values: FeatureFlagsFormValues
): FeatureFlags {
  return {
    launchPromoEnabled: values.launchPromoEnabled,
    launchPromoPlanCode: values.launchPromoPlanCode.trim(),
    launchPromoEndsAt: localInputToIso(values.launchPromoEndsAt),
    singleBoostPriceEgp: values.singleBoostPriceEgp,
    requireWhatsAppOtpOnFirstListing: values.requireWhatsAppOtpOnFirstListing,
    paidPlansEnabled: values.paidPlansEnabled,
    individualsOnlyDefault: values.individualsOnlyDefault,
    freeLimitIndividual: values.freeLimitIndividual,
    freeLimitMerchant: values.freeLimitMerchant,
    freeDurationDays: values.freeDurationDays,
    videoMaxSeconds: values.videoMaxSeconds,
    videoMaxMb: values.videoMaxMb,
    minVersionIos: values.minVersionIos.trim(),
    minVersionAndroid: values.minVersionAndroid.trim(),
    storeUrlIos: values.storeUrlIos.trim(),
    storeUrlAndroid: values.storeUrlAndroid.trim(),
  };
}
