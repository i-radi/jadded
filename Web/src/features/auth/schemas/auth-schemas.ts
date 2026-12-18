import { z } from "zod";
import { createTranslator, type TranslateFn } from "@/lib/i18n";

export const EGYPTIAN_MOBILE_REGEX = /^(\+20|0)?1[0125]\d{8}$/;
export const OTP_CODE_REGEX = /^\d{6}$/;

export function createLoginSchema(t: TranslateFn) {
  return z.object({
    email: z.string().trim().email(t("val.emailInvalid")),
    password: z.string().min(6, t("val.passwordMin6")),
  });
}

export function createRegisterSchema(t: TranslateFn) {
  return z
    .object({
      fullName: z
        .string()
        .trim()
        .min(2, t("val.fullNameMin"))
        .max(160, t("val.fullNameMax")),
      email: z.string().trim().email(t("val.emailInvalid")),
      phoneNumber: z
        .string()
        .trim()
        .regex(EGYPTIAN_MOBILE_REGEX, t("val.phoneInvalid")),
      accountType: z.enum(["Individual", "Merchant"]),
      showroomName: z.string().trim().max(160).optional(),
      password: z
        .string()
        .min(8, t("val.passwordMin8"))
        .regex(/[A-Z]/, t("val.passwordUpper"))
        .regex(/[0-9]/, t("val.passwordNumber")),
      confirmPassword: z.string().min(1, t("val.confirmRequired")),
    })
    .superRefine((data, ctx) => {
      if (data.password !== data.confirmPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("val.passwordsMismatch"),
          path: ["confirmPassword"],
        });
      }

      if (
        data.accountType === "Merchant" &&
        (!data.showroomName || data.showroomName.trim().length < 2)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("val.showroomRequired"),
          path: ["showroomName"],
        });
      }
    });
}

export function createVerifyEmailSchema(t: TranslateFn) {
  return z.object({
    email: z.string().trim().email(t("val.emailInvalid")),
    code: z
      .string()
      .trim()
      .min(1, t("val.otpRequired"))
      .regex(OTP_CODE_REGEX, t("val.otpFormat")),
  });
}

export function createCompleteProfileSchema(t: TranslateFn) {
  return z
    .object({
      fullName: z
        .string()
        .trim()
        .min(2, t("val.fullNameMin"))
        .max(160, t("val.fullNameMax")),
      phoneNumber: z
        .string()
        .trim()
        .regex(EGYPTIAN_MOBILE_REGEX, t("val.phoneInvalid")),
      accountType: z.enum(["Individual", "Merchant"]),
      showroomName: z.string().trim().max(160).optional(),
    })
    .superRefine((data, ctx) => {
      if (
        data.accountType === "Merchant" &&
        (!data.showroomName || data.showroomName.trim().length < 2)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("val.showroomRequired"),
          path: ["showroomName"],
        });
      }
    });
}

const defaultT = createTranslator("en");
export const loginSchema = createLoginSchema(defaultT);
export const registerSchema = createRegisterSchema(defaultT);
export const verifyEmailSchema = createVerifyEmailSchema(defaultT);
export const completeProfileSchema = createCompleteProfileSchema(defaultT);

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type VerifyEmailFormValues = z.infer<typeof verifyEmailSchema>;
export type CompleteProfileFormValues = z.infer<typeof completeProfileSchema>;
