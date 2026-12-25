import { getDocumentLang } from "@/lib/i18n/lang";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { isAppError } from "@/lib/errors/app-error";
import {
  createTranslator,
  type WebLang,
  type WebTranslationKey,
} from "@/lib/i18n";
import { formatNumber } from "@/lib/i18n/format";

/** Sprint 7 API error codes (subscriptions, payments, boosts, WhatsApp OTP). */
const SPRINT7_ERROR_KEYS: Record<string, WebTranslationKey> = {
  PHONE_VERIFICATION_REQUIRED: "err.phoneVerificationRequired",
  PHONE_ALREADY_VERIFIED: "err.phoneAlreadyVerified",
  WHATSAPP_OTP_UNAVAILABLE: "err.whatsappOtpUnavailable",
  PLAN_NOT_FOUND: "err.planNotFound",
  PLAN_NOT_PURCHASABLE: "err.planNotPurchasable",
  STARTER_PLAN_PROTECTED: "err.starterPlanProtected",
  PAYMENT_PROVIDER_UNAVAILABLE: "err.paymentProviderUnavailable",
  PAYMENT_FAILED: "err.paymentFailed",
  PAYMENT_PROOF_REQUIRED: "err.paymentProofRequired",
  DUPLICATE_PAYMENT_REFERENCE: "err.duplicatePaymentReference",
  PAYMENT_PROOF_ALREADY_PENDING: "err.paymentProofAlreadyPending",
  PAYMENT_PROOF_NOT_FOUND: "err.paymentProofNotFound",
  PAYMENT_PROOF_NOT_PENDING: "err.paymentProofNotPending",
  MANUAL_PAYMENT_UNAVAILABLE: "err.manualPaymentUnavailable",
  SUBSCRIPTION_NOT_FOUND: "err.subscriptionNotFound",
  LISTING_NOT_BOOSTABLE: "err.listingNotBoostable",
  LISTING_ALREADY_BOOSTED: "err.listingAlreadyBoosted",
  BOOST_NOT_AVAILABLE: "err.boostNotAvailable",
  PAID_PLANS_DISABLED: "err.paidPlansDisabled",
};

/** Security hardening codes (STORY-056). */
const STORY056_ERROR_KEYS: Record<string, WebTranslationKey> = {
  PHONE_ALREADY_IN_USE: "err.phoneAlreadyInUse",
  REAUTH_REQUIRED: "err.reauthRequired",
  REAUTH_FAILED: "err.reauthFailed",
  ADMIN_SELF_DELETE_NOT_ALLOWED: "err.adminSelfDelete",
  PRIVATE_STORAGE_UNCONFIGURED: "err.privateStorageUnconfigured",
};

/** Listing video codes (STORY-038). */
const STORY038_ERROR_KEYS: Record<string, WebTranslationKey> = {
  VIDEO_TOO_LARGE: "err.videoTooLarge",
  VIDEO_TYPE_NOT_ALLOWED: "err.videoTypeNotAllowed",
  VIDEO_UNREADABLE: "err.videoUnreadable",
  VIDEO_TOO_LONG: "err.videoTooLong",
  VIDEO_NOT_FOUND: "err.videoNotFound",
  VIDEO_UPLOAD_LIMIT: "err.videoUploadLimit",
  VIDEO_UPLOAD_BUSY: "err.videoUploadBusy",
  VIDEO_NOT_ALLOWED_FOR_CATEGORY: "err.videoNotAllowedForCategory",
  STORAGE_QUOTA_EXCEEDED: "err.storageQuotaExceeded",
};

/** Blocking and admin phone codes (STORY-060). */
const STORY060_ERROR_KEYS: Record<string, WebTranslationKey> = {
  USER_BLOCKED: "err.userBlocked",
  SELLER_BLOCKED_BY_YOU: "err.sellerBlockedByYou",
  CANNOT_BLOCK_SELF: "err.cannotBlockSelf",
  CANNOT_BLOCK_ADMIN: "err.cannotBlockAdmin",
  BLOCK_LIMIT_REACHED: "err.blockLimitReached",
  USER_NOT_FOUND: "err.userNotFound",
  PHONE_NOT_SET: "err.phoneNotSet",
};

/** Admin listing-limit, reclassification and takedown codes (STORY-052). */
const STORY052_ERROR_KEYS: Record<string, WebTranslationKey> = {
  LISTING_LIMIT_NOT_ALLOWED: "err.listingLimitNotAllowed",
  TARGET_USER_BANNED: "err.targetUserBanned",
  ACCOUNT_ALREADY_INDIVIDUAL: "err.accountAlreadyIndividual",
  CONCURRENCY_CONFLICT: "err.concurrencyConflict",
  LISTING_NOT_TAKEDOWNABLE: "err.listingNotTakedownable",
};

/** Terms acceptance codes (STORY-058). */
const STORY058_ERROR_KEYS: Record<string, WebTranslationKey> = {
  TERMS_ACCEPTANCE_REQUIRED: "err.termsRequired",
  TERMS_VERSION_OUTDATED: "err.termsOutdated",
};

function resolveLang(explicitLang?: WebLang): WebLang {
  if (explicitLang) return explicitLang;
  return getDocumentLang();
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
    if (error.apiCode === "PASSWORD_CURRENT_INVALID") {
      return t("err.passwordCurrentInvalid");
    }
    if (error.apiCode === "PASSWORD_NOT_SET") {
      return t("err.passwordNotSet");
    }
    if (error.apiCode === "PASSWORD_SAME_AS_CURRENT") {
      return t("err.passwordSameAsCurrent");
    }
    if (error.apiCode === "CONTACT_AUTH_REQUIRED") {
      return t("err.contactAuthRequired");
    }
    if (error.apiCode === "SELLER_CONTACT_UNAVAILABLE") {
      return t("err.sellerContactUnavailable");
    }
    if (error.apiCode === "EXPORT_TOO_LARGE") {
      const count = (key: string) => {
        const value = Number(error.fieldErrors?.[key]?.[0]);
        return Number.isFinite(value) && value > 0
          ? formatNumber(value, activeLang)
          : null;
      };
      const total = count("total");
      const limit = count("limit");
      return total && limit
        ? t("err.exportTooLarge")
            .replace("{total}", total)
            .replace("{limit}", limit)
        : t("err.exportTooLargeGeneric");
    }
    // Before the generic 429: this lock is measured in minutes.
    if (error.apiCode === "TOO_MANY_ATTEMPTS") {
      return error.retryAfterSeconds && error.retryAfterSeconds > 0
        ? t("err.tooManyAttempts").replace(
            "{minutes}",
            String(Math.ceil(error.retryAfterSeconds / 60))
          )
        : t("err.tooManyAttemptsGeneric");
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
    if (error.apiCode === "DISTRICT_SLUG_DUPLICATE") {
      return t("err.districtSlugDuplicate");
    }
    if (error.apiCode === "DISTRICT_COORDINATES_INVALID") {
      return t("err.districtCoordinatesInvalid");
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
    if (error.apiCode === "FILE_TOO_LARGE") {
      return t("err.fileTooLarge");
    }
    if (error.apiCode === "INVALID_FILE_TYPE") {
      return t("err.invalidFileType");
    }
    if (error.apiCode === "LISTING_QUOTA_EXCEEDED") {
      return t("err.listingQuotaExceeded");
    }
    if (error.apiCode === "CATEGORY_PRICE_BELOW_MINIMUM") {
      return t("err.categoryPriceBelowMinimum");
    }
    if (error.apiCode === "DEFECT_DESCRIPTION_REQUIRED") {
      return t("err.defectDescriptionRequired");
    }
    if (error.apiCode === "LISTING_MIN_PHOTOS_REQUIRED") {
      return t("err.listingMinPhotosRequired");
    }
    if (error.apiCode === "LISTING_NOT_RENEWABLE") {
      return t("err.listingNotRenewable");
    }
    if (error.apiCode === "LISTING_NOT_REACTIVATABLE") {
      return t("err.listingNotReactivatable");
    }
    if (error.apiCode === "LISTING_NOT_RESUBMITTABLE") {
      return t("err.listingNotResubmittable");
    }
    if (error.apiCode === "CATEGORY_LEAF_REQUIRED") {
      return t("err.categoryLeafRequired");
    }
    if (error.apiCode === "CATEGORY_INACTIVE") {
      return t("err.categoryInactive");
    }
    if (error.apiCode === "LISTING_ATTRIBUTES_INVALID") {
      return t("err.listingAttributesInvalid");
    }
    if (error.apiCode === "LISTING_NOT_FOUND") {
      return t("err.listingNotFound");
    }
    if (error.apiCode === "LISTING_FORBIDDEN") {
      return t("err.listingForbidden");
    }
    if (error.apiCode === "LISTING_NOT_EDITABLE") {
      return t("err.listingNotEditable");
    }
    if (error.apiCode === "LISTING_NOT_MARKABLE_SOLD") {
      return t("err.listingNotMarkableSold");
    }
    if (error.apiCode === "LISTING_UNDER_REVIEW_CANNOT_DELETE") {
      return t("err.listingUnderReviewCannotDelete");
    }
    if (error.apiCode === "MODERATION_NOTE_REQUIRED") {
      return t("err.moderationNoteRequired");
    }
    if (error.apiCode === "LISTING_NOT_MODERATABLE") {
      return t("err.listingNotModeratable");
    }
    if (error.apiCode === "CANNOT_REPORT_OWN_LISTING") {
      return t("err.cannotReportOwnListing");
    }
    if (error.apiCode === "LISTING_NOT_REPORTABLE") {
      return t("err.listingNotReportable");
    }
    if (error.apiCode === "DUPLICATE_REPORT") {
      return t("err.duplicateReport");
    }
    if (error.apiCode === "REPORT_NOT_FOUND") {
      return t("err.reportNotFound");
    }
    if (error.apiCode === "NO_OPEN_REPORTS") {
      return t("err.noOpenReports");
    }
    const sprint7Key = error.apiCode
      ? (SPRINT7_ERROR_KEYS[error.apiCode] ??
        STORY052_ERROR_KEYS[error.apiCode] ??
        STORY056_ERROR_KEYS[error.apiCode] ??
        STORY038_ERROR_KEYS[error.apiCode] ??
        STORY060_ERROR_KEYS[error.apiCode] ??
        STORY058_ERROR_KEYS[error.apiCode])
      : undefined;
    if (sprint7Key) {
      return t(sprint7Key);
    }
    // After the specific codes: several of them are also sent with 429.
    if (error.apiCode === "OTP_RATE_LIMITED" || error.code === "RATE_LIMITED") {
      if (typeof error.retryAfterSeconds === "number" && error.retryAfterSeconds > 0) {
        return t("err.otpRateLimited").replace(
          "{seconds}",
          String(error.retryAfterSeconds)
        );
      }
      return t("err.otpRateLimitedGeneric");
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
