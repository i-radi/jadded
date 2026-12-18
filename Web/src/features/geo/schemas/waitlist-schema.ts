import { z } from "zod";
import { createTranslator, type TranslateFn } from "@/lib/i18n";

export const EGYPTIAN_MOBILE_REGEX = /^(\+20|0)?1[0125]\d{8}$/;

export function createWaitlistSchema(t: TranslateFn) {
  return z
    .object({
      phoneNumber: z.string().trim().optional(),
      email: z.string().trim().optional(),
    })
    .superRefine((data, ctx) => {
      const hasPhone = Boolean(data.phoneNumber && data.phoneNumber.length > 0);
      const hasEmail = Boolean(data.email && data.email.length > 0);

      if (!hasPhone && !hasEmail) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("val.waitlistContactRequired"),
          path: ["phoneNumber"],
        });
        return;
      }

      if (hasPhone && !EGYPTIAN_MOBILE_REGEX.test(data.phoneNumber ?? "")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("val.phoneInvalid"),
          path: ["phoneNumber"],
        });
      }

      if (hasEmail) {
        const emailResult = z.string().email().safeParse(data.email);
        if (!emailResult.success) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t("val.emailInvalid"),
            path: ["email"],
          });
        }
      }
    });
}

const defaultT = createTranslator("en");
export const waitlistSchema = createWaitlistSchema(defaultT);
export type WaitlistFormValues = z.infer<typeof waitlistSchema>;
