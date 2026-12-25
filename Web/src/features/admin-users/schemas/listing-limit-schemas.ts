import { z } from "zod";
import type { TranslateFn } from "@/lib/i18n";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A local date as the `YYYY-MM-DD` value of a date input. */
export function toDateInputValue(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function maxLimitDate(now = new Date()): string {
  return toDateInputValue(new Date(now.getTime() + 365 * DAY_MS));
}

/**
 * The override lasts to the end of the chosen day, but never past the API's
 * 365-day ceiling (the margin covers a slow request or a fast client clock).
 */
export function toLimitUntil(date: string, now = new Date()): string {
  const endOfDay = new Date(`${date}T23:59:59`).getTime();
  const ceiling = now.getTime() + 365 * DAY_MS - 5 * 60 * 1000;
  return new Date(Math.min(endOfDay, ceiling)).toISOString();
}

export function createSetListingLimitSchema(t: TranslateFn) {
  return z.object({
    limit: z
      .string()
      .trim()
      .refine((value) => {
        const limit = Number(value);
        return Number.isInteger(limit) && limit >= 1 && limit <= 50;
      }, t("adminUsers.limitRange")),
    until: z
      .string()
      .refine(
        (value) =>
          value !== "" &&
          value >= toDateInputValue(new Date()) &&
          value <= maxLimitDate(),
        t("adminUsers.limitUntilRange")
      ),
    reason: z
      .string()
      .trim()
      .min(5, t("adminUsers.reasonRange500"))
      .max(500, t("adminUsers.reasonRange500")),
  });
}

export function createRemoveListingLimitSchema(t: TranslateFn) {
  return z.object({
    reason: z.string().trim().max(500, t("val.noteMax")),
  });
}

export function createMakeIndividualSchema(t: TranslateFn) {
  return z.object({
    reason: z
      .string()
      .trim()
      .min(5, t("adminUsers.reasonRange300"))
      .max(300, t("adminUsers.reasonRange300")),
  });
}
