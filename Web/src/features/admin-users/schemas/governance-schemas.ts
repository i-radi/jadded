import { z } from "zod";
import type { TranslateFn } from "@/lib/i18n";

export function createBanUserSchema(t: TranslateFn) {
  return z.object({
    reason: z
      .string()
      .trim()
      .min(5, t("val.banReasonMin"))
      .max(500, t("val.banReasonMax")),
  });
}

export function createUnbanUserSchema(t: TranslateFn) {
  return z.object({
    note: z.string().trim().max(500, t("val.noteMax")).optional(),
  });
}

export function createUpdateRoleSchema(t: TranslateFn) {
  return z.object({
    reason: z.string().trim().max(500, t("val.noteMax")).optional(),
  });
}

export type BanUserFormValues = z.infer<ReturnType<typeof createBanUserSchema>>;
export type UnbanUserFormValues = z.infer<
  ReturnType<typeof createUnbanUserSchema>
>;
export type UpdateRoleFormValues = z.infer<
  ReturnType<typeof createUpdateRoleSchema>
>;
