import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { isAppError } from "@/lib/errors/app-error";
import { createTranslator, type WebLang } from "@/lib/i18n";

function resolveLang(explicitLang?: WebLang): WebLang {
  if (explicitLang) return explicitLang;
  if (typeof document !== "undefined") {
    return document.documentElement.dir === "ltr" ? "en" : "ar";
  }
  return "ar";
}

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
  lang?: WebLang
): string {
  const activeLang = resolveLang(lang);
  const t = createTranslator(activeLang);

  if (isAppError(error)) {
    if (error.apiCode === "EMAIL_VERIFICATION_REQUIRED") {
      return t("err.emailVerificationRequired");
    }
    if (error.apiCode === "OTP_INVALID_OR_EXPIRED") {
      return t("err.otpInvalidOrExpired");
    }
    if (error.apiCode === "OTP_RATE_LIMITED" || error.code === "RATE_LIMITED") {
      if (typeof error.retryAfterSeconds === "number" && error.retryAfterSeconds > 0) {
        return t("err.otpRateLimited").replace(
          "{seconds}",
          String(error.retryAfterSeconds)
        );
      }
      return t("err.otpRateLimitedGeneric");
    }
    if (error.apiCode === "OAUTH_TOKEN_INVALID") {
      return t("err.oauthTokenInvalid");
    }
    if (error.apiCode === "OAUTH_PROVIDER_UNCONFIGURED") {
      return t("err.oauthUnconfigured");
    }
    if (error.apiCode === "OAUTH_EMAIL_UNVERIFIED") {
      return t("err.oauthEmailUnverified");
    }
    if (error.apiCode === "SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN") {
      return t("err.socialAdminNotAllowed");
    }
    if (error.apiCode === "USER_BANNED") {
      return t("err.userBanned");
    }
    if (error.apiCode === "PROFILE_PHONE_REQUIRED") {
      return t("err.profilePhoneRequired");
    }
    if (error.apiCode === "CANNOT_BAN_ADMIN") {
      return t("err.cannotBanAdmin");
    }
    if (error.apiCode === "SELF_ROLE_CHANGE_NOT_ALLOWED") {
      return t("err.selfRoleChangeNotAllowed");
    }
    if (error.apiCode === "LAST_ADMIN_PROTECTED") {
      return t("err.lastAdminProtected");
    }
    if (error.apiCode === "LAST_ACTIVE_GOVERNORATE_PROTECTED") {
      return t("err.lastActiveGovernorateProtected");
    }
    if (error.apiCode === "GOVERNORATE_NOT_FOUND") {
      return t("err.governorateNotFound");
    }
    if (error.apiCode === "DISTRICT_NOT_FOUND") {
      return t("err.districtNotFound");
    }
    if (error.apiCode === "GEO_AREA_INACTIVE") {
      return t("err.geoAreaInactive");
    }
    if (error.apiCode === "GEO_AREA_ALREADY_ACTIVE") {
      return t("err.geoAreaAlreadyActive");
    }
    if (error.apiCode === "CATEGORY_NOT_FOUND") {
      return t("err.categoryNotFound");
    }
    if (error.apiCode === "CATEGORY_SLUG_DUPLICATE") {
      return t("err.categorySlugDuplicate");
    }
    if (error.apiCode === "CATEGORY_DEPTH_EXCEEDED") {
      return t("err.categoryDepthExceeded");
    }
    if (error.apiCode === "INVALID_CATEGORY_PRICE_RANGE") {
      return t("err.invalidCategoryPriceRange");
    }
    if (error.apiCode === "CATEGORY_HAS_ACTIVE_CHILDREN") {
      return t("err.categoryHasActiveChildren");
    }

    const lower = error.message.toLowerCase();
    if (lower.includes("invalid email or password") || lower.includes("invalid credentials")) {
      return t("err.invalidCredentials");
    }
    if (lower.includes("already exists")) {
      return t("err.emailExists");
    }
    if (lower.includes("banned") || lower.includes("inactive")) {
      return t("err.userBanned");
    }
    if (error.code === "UNAUTHORIZED") return t("err.unauthorized");
    if (error.code === "FORBIDDEN") return t("err.forbidden");
    if (error.code === "CONFLICT") return t("err.emailExists");
    if (error.code === "NETWORK_ERROR") return t("err.network");
    if (error.code === "SERVER_ERROR" || error.code === "TIMEOUT") return t("err.unavailable");

    return activeLang === "en" ? error.message : t("err.generic");
  }

  if (error instanceof Error && error.message && activeLang === "en") {
    return error.message;
  }

  return t("err.generic");
}
