import { z } from "zod";
import type { TranslateFn } from "@/lib/i18n";

export const OTP_LENGTH = 6;
export const DEFAULT_RESEND_SECONDS = 60;

export function createWhatsAppOtpSchema(t: TranslateFn) {
  return z.object({
    code: z
      .string()
      .min(1, t("val.otpRequired"))
      .regex(/^\d{6}$/, t("val.otpFormat")),
  });
}

export type WhatsAppOtpFormValues = z.infer<
  ReturnType<typeof createWhatsAppOtpSchema>
>;

/** Keeps only digits and caps the value at the OTP length. */
export function sanitizeOtpInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

/** Picks a positive cooldown from the API, falling back to 60 seconds. */
export function resolveResendSeconds(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.ceil(value)
    : DEFAULT_RESEND_SECONDS;
}
