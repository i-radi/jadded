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

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** The one password rule shared by registration, reset and change. */
export function createPasswordSchema(t: TranslateFn) {
  return z
    .string()
    .min(PASSWORD_MIN_LENGTH, t("val.passwordMin8"))
    .max(PASSWORD_MAX_LENGTH, t("val.passwordMax"))
    .regex(/[A-Z]/, t("val.passwordUpper"))
    .regex(/[0-9]/, t("val.passwordNumber"));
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
      password: createPasswordSchema(t),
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

function createOtpCodeSchema(t: TranslateFn) {
  return z
    .string()
    .trim()
    .min(1, t("val.otpRequired"))
    .regex(OTP_CODE_REGEX, t("val.otpFormat"));
}

export function createVerifyEmailSchema(t: TranslateFn) {
  return z.object({
    email: z.string().trim().email(t("val.emailInvalid")),
    code: createOtpCodeSchema(t),
  });
}

export function createForgotPasswordSchema(t: TranslateFn) {
  return z.object({
    email: z.string().trim().email(t("val.emailInvalid")),
  });
}

export function createResetPasswordSchema(t: TranslateFn) {
  return z
    .object({
      email: z.string().trim().email(t("val.emailInvalid")),
      code: createOtpCodeSchema(t),
      newPassword: createPasswordSchema(t),
      confirmPassword: z.string().min(1, t("val.confirmRequired")),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: t("val.passwordsMismatch"),
      path: ["confirmPassword"],
    });
}

export function createChangePasswordSchema(t: TranslateFn) {
  return z
    .object({
      currentPassword: z.string().min(1, t("val.currentPasswordRequired")),
      newPassword: createPasswordSchema(t),
      confirmPassword: z.string().min(1, t("val.confirmRequired")),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: t("val.passwordsMismatch"),
      path: ["confirmPassword"],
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
export const forgotPasswordSchema = createForgotPasswordSchema(defaultT);
export const resetPasswordSchema = createResetPasswordSchema(defaultT);
export const changePasswordSchema = createChangePasswordSchema(defaultT);

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type VerifyEmailFormValues = z.infer<typeof verifyEmailSchema>;
export type CompleteProfileFormValues = z.infer<typeof completeProfileSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
