import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { isAppError } from "@/lib/errors/app-error";

/**
 * Maps ASP.NET Core FluentValidation / ModelState field errors onto
 * React Hook Form fields. Returns true if at least one field error was applied.
 */
export function applyServerValidationErrors<TFieldValues extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<TFieldValues>
): boolean {
  if (!isAppError(error) || !error.fieldErrors) {
    return false;
  }

  let applied = false;
  for (const [field, messages] of Object.entries(error.fieldErrors)) {
    const firstMessage = messages[0];
    if (!firstMessage) continue;

    setError(field as Path<TFieldValues>, {
      type: "server",
      message: firstMessage,
    });
    applied = true;
  }

  return applied;
}

export function getUserFriendlyErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (isAppError(error)) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
