import { z } from "zod";

export const EGYPTIAN_MOBILE_REGEX = /^(\+20|0)?1[0125]\d{8}$/;

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(160, "Full name is too long."),
    email: z.string().trim().email("Please enter a valid email address."),
    phoneNumber: z
      .string()
      .trim()
      .regex(
        EGYPTIAN_MOBILE_REGEX,
        "Please enter a valid Egyptian mobile number (e.g. 01012345678)."
      ),
    accountType: z.enum(["Individual", "Merchant"]),
    showroomName: z.string().trim().max(160).optional(),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter.")
      .regex(/[0-9]/, "Password must contain at least one number."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Passwords do not match.",
        path: ["confirmPassword"],
      });
    }

    if (
      data.accountType === "Merchant" &&
      (!data.showroomName || data.showroomName.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Showroom name is required for Merchant accounts.",
        path: ["showroomName"],
      });
    }
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;
