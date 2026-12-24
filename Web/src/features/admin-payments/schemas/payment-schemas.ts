import { z } from "zod";
import type { TranslateFn } from "@/lib/i18n";

export function createApproveProofSchema(t: TranslateFn) {
  return z.object({
    note: z.string().trim().max(500, t("val.noteMax")),
  });
}

export function createRejectProofSchema(t: TranslateFn) {
  return z.object({
    reason: z
      .string()
      .trim()
      .min(3, t("val.rejectReasonMin"))
      .max(500, t("val.noteMax")),
  });
}

export function createPaymentSettingsSchema(t: TranslateFn) {
  return z.object({
    instaPayAddress: z.string().trim().max(120, t("val.fieldMax")),
    instaPayBeneficiary: z.string().trim().max(120, t("val.fieldMax")),
    vodafoneCashNumber: z.string().trim().max(20, t("val.fieldMax")),
    manualReviewSlaTextAr: z
      .string()
      .trim()
      .min(1, t("val.fieldRequired"))
      .max(120, t("val.fieldMax")),
    manualReviewSlaTextEn: z
      .string()
      .trim()
      .min(1, t("val.fieldRequired"))
      .max(120, t("val.fieldMax")),
  });
}

export type ApproveProofFormValues = z.infer<
  ReturnType<typeof createApproveProofSchema>
>;
export type RejectProofFormValues = z.infer<
  ReturnType<typeof createRejectProofSchema>
>;
export type PaymentSettingsFormValues = z.infer<
  ReturnType<typeof createPaymentSettingsSchema>
>;
