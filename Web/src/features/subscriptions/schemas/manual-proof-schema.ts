import { z } from "zod";
import type { TranslateFn } from "@/lib/i18n";

export const MANUAL_PAYMENT_METHODS = ["InstaPay", "VodafoneCash"] as const;

export function createManualProofSchema(t: TranslateFn) {
  return z.object({
    method: z.enum(MANUAL_PAYMENT_METHODS, { error: t("val.fieldRequired") }),
    referenceNumber: z
      .string()
      .trim()
      .min(1, t("val.referenceRequired"))
      .max(64, t("val.referenceMax")),
    screenshotStorageKey: z.string().min(1, t("val.screenshotRequired")),
    screenshotUrl: z.string().min(1, t("val.screenshotRequired")),
  });
}

export type ManualProofFormValues = z.infer<
  ReturnType<typeof createManualProofSchema>
>;
