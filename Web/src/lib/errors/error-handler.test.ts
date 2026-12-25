import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { ar, en } from "@/lib/i18n";

const SPRINT7_CODES = {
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
  LISTING_NOT_RENEWABLE: "err.listingNotRenewable",
  LISTING_NOT_REACTIVATABLE: "err.listingNotReactivatable",
  LISTING_NOT_EDITABLE: "err.listingNotEditable",
  LISTING_QUOTA_EXCEEDED: "err.listingQuotaExceeded",
  LISTING_LIMIT_NOT_ALLOWED: "err.listingLimitNotAllowed",
  TARGET_USER_BANNED: "err.targetUserBanned",
  ACCOUNT_ALREADY_INDIVIDUAL: "err.accountAlreadyIndividual",
  CONCURRENCY_CONFLICT: "err.concurrencyConflict",
  LISTING_NOT_TAKEDOWNABLE: "err.listingNotTakedownable",
} as const;

describe("getUserFriendlyErrorMessage — Sprint 7 codes", () => {
  it.each(Object.entries(SPRINT7_CODES))(
    "localizes %s in Arabic and English",
    (apiCode, key) => {
      const error = new AppError({
        message: "raw server message",
        code: "CONFLICT",
        apiCode,
        status: 409,
      });
      expect(getUserFriendlyErrorMessage(error, "en")).toBe(en[key]);
      expect(getUserFriendlyErrorMessage(error, "ar")).toBe(ar[key]);
    }
  );

  it("keeps the OTP cooldown message with the retry delay", () => {
    const error = new AppError({
      message: "Too many requests",
      code: "RATE_LIMITED",
      apiCode: "OTP_RATE_LIMITED",
      status: 429,
      retryAfterSeconds: 42,
    });
    expect(getUserFriendlyErrorMessage(error, "en")).toContain("42");
  });
});

describe("getUserFriendlyErrorMessage — specific codes sent with 429", () => {
  const limited = (apiCode?: string) =>
    new AppError({ message: "raw", code: "RATE_LIMITED", apiCode, status: 429 });

  it.each([
    ["VIDEO_UPLOAD_LIMIT", "err.videoUploadLimit"],
    ["VIDEO_UPLOAD_BUSY", "err.videoUploadBusy"],
    ["TOO_MANY_ATTEMPTS", "err.tooManyAttemptsGeneric"],
    ["OTP_RATE_LIMITED", "err.otpRateLimitedGeneric"],
    ["TOO_MANY_REQUESTS", "err.otpRateLimitedGeneric"],
    [undefined, "err.otpRateLimitedGeneric"],
  ] as const)("localizes %s", (apiCode, key) => {
    expect(getUserFriendlyErrorMessage(limited(apiCode), "en")).toBe(en[key]);
    expect(getUserFriendlyErrorMessage(limited(apiCode), "ar")).toBe(ar[key]);
  });

  it("localizes a stale video", () => {
    const error = new AppError({
      message: "raw",
      code: "VALIDATION_ERROR",
      apiCode: "VIDEO_NOT_FOUND",
      status: 422,
    });
    expect(getUserFriendlyErrorMessage(error, "en")).toBe(en["err.videoNotFound"]);
    expect(getUserFriendlyErrorMessage(error, "ar")).toBe(ar["err.videoNotFound"]);
  });
});
