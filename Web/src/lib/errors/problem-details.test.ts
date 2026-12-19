import { describe, expect, it } from "vitest";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import {
  normalizeFieldKey,
  parseProblemDetails,
} from "@/lib/errors/problem-details";

describe("RFC 7807 ProblemDetails parser", () => {
  it("converts ASP.NET Core PascalCase keys to camelCase", () => {
    expect(normalizeFieldKey("Email")).toBe("email");
    expect(normalizeFieldKey("Address.ZipCode")).toBe("address.zipCode");
  });

  it("parses ASP.NET Core ValidationProblemDetails into AppError", () => {
    const error = parseProblemDetails(400, {
      title: "One or more validation errors occurred.",
      status: 400,
      traceId: "00-abc123",
      errors: {
        Email: ["Email is already registered."],
        Password: ["Password must contain a digit."],
      },
    });

    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.status).toBe(400);
    expect(error.traceId).toBe("00-abc123");
    expect(error.isValidationError).toBe(true);
    expect(error.fieldErrors).toEqual({
      email: ["Email is already registered."],
      password: ["Password must contain a digit."],
    });
  });

  it("marks 5xx errors as retryable and 401 errors as auth errors", () => {
    const authErr = parseProblemDetails(401, {
      title: "Unauthorized",
      detail: "Token expired",
    });
    expect(authErr.code).toBe("UNAUTHORIZED");
    expect(authErr.isAuthError).toBe(true);
    expect(authErr.isRetryable).toBe(false);

    const serverErr = parseProblemDetails(503, {
      title: "Service Unavailable",
    });
    expect(serverErr.code).toBe("SERVER_ERROR");
    expect(serverErr.isRetryable).toBe(true);
  });

  it("parses Jadded { success: false, requestId, error } envelope", () => {
    const error = parseProblemDetails(400, {
      success: false,
      requestId: "11111111-2222-3333-4444-555555555555",
      error: {
        code: "VALIDATION_ERROR",
        message: "One or more validation errors occurred.",
        details: {
          Sku: ["SKU is required."],
          Price: ["Price must be >= 0."],
        },
        fieldCodes: {
          Sku: ["VALIDATION_ERROR"],
        },
      },
    });

    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.status).toBe(400);
    expect(error.traceId).toBe("11111111-2222-3333-4444-555555555555");
    expect(error.isValidationError).toBe(true);
    expect(error.fieldErrors).toEqual({
      sku: ["SKU is required."],
      price: ["Price must be >= 0."],
    });
  });

  it("preserves envelope.error.code in apiCode and retryAfterSeconds and localizes OTP errors in EN/AR", () => {
    const emailUnverified = parseProblemDetails(403, {
      success: false,
      requestId: "req-403",
      error: {
        code: "EMAIL_VERIFICATION_REQUIRED",
        message: "Email verification is required.",
      },
    });
    expect(emailUnverified.code).toBe("FORBIDDEN");
    expect(emailUnverified.apiCode).toBe("EMAIL_VERIFICATION_REQUIRED");
    expect(getUserFriendlyErrorMessage(emailUnverified, "en")).toContain(
      "verify your email"
    );
    expect(getUserFriendlyErrorMessage(emailUnverified, "ar")).toContain(
      "تأكيد بريدك الإلكتروني"
    );

    const otpInvalid = parseProblemDetails(400, {
      success: false,
      requestId: "req-400",
      error: {
        code: "OTP_INVALID_OR_EXPIRED",
        message: "Invalid or expired OTP.",
      },
    });
    expect(otpInvalid.apiCode).toBe("OTP_INVALID_OR_EXPIRED");
    expect(getUserFriendlyErrorMessage(otpInvalid, "en")).toContain(
      "invalid or has expired"
    );
    expect(getUserFriendlyErrorMessage(otpInvalid, "ar")).toContain(
      "رمز التحقق غير صحيح"
    );

    const rateLimited = parseProblemDetails(
      429,
      {
        success: false,
        requestId: "req-429",
        error: {
          code: "OTP_RATE_LIMITED",
          message: "Rate limited.",
        },
      },
      undefined,
      { retryAfterSeconds: 42 }
    );
    expect(rateLimited.code).toBe("RATE_LIMITED");
    expect(rateLimited.apiCode).toBe("OTP_RATE_LIMITED");
    expect(rateLimited.retryAfterSeconds).toBe(42);
    expect(getUserFriendlyErrorMessage(rateLimited, "en")).toContain("42");
    expect(getUserFriendlyErrorMessage(rateLimited, "ar")).toContain("42");
    expect(getUserFriendlyErrorMessage(rateLimited, "ar")).not.toContain(
      "Rate limited"
    );
  });

  it("localizes Google OAuth and profile completion error codes in EN and AR", () => {
    const codes = [
      "OAUTH_TOKEN_INVALID",
      "OAUTH_PROVIDER_UNCONFIGURED",
      "OAUTH_EMAIL_UNVERIFIED",
      "SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN",
      "USER_BANNED",
      "PROFILE_PHONE_REQUIRED",
      "CANNOT_BAN_ADMIN",
      "SELF_ROLE_CHANGE_NOT_ALLOWED",
      "LAST_ADMIN_PROTECTED",
      "LAST_ACTIVE_GOVERNORATE_PROTECTED",
      "GOVERNORATE_NOT_FOUND",
      "DISTRICT_NOT_FOUND",
      "GEO_AREA_INACTIVE",
      "GEO_AREA_ALREADY_ACTIVE",
      "CATEGORY_NOT_FOUND",
      "CATEGORY_SLUG_DUPLICATE",
      "CATEGORY_DEPTH_EXCEEDED",
      "INVALID_CATEGORY_PRICE_RANGE",
      "CATEGORY_HAS_ACTIVE_CHILDREN",
      "FILE_TOO_LARGE",
      "INVALID_FILE_TYPE",
      "LISTING_QUOTA_EXCEEDED",
      "CATEGORY_PRICE_BELOW_MINIMUM",
      "DEFECT_DESCRIPTION_REQUIRED",
      "LISTING_MIN_PHOTOS_REQUIRED",
      "LISTING_NOT_RESUBMITTABLE",
      "CATEGORY_LEAF_REQUIRED",
      "CATEGORY_INACTIVE",
      "LISTING_ATTRIBUTES_INVALID",
      "LISTING_NOT_FOUND",
      "LISTING_FORBIDDEN",
      "LISTING_NOT_EDITABLE",
      "LISTING_NOT_MARKABLE_SOLD",
      "LISTING_UNDER_REVIEW_CANNOT_DELETE",
      "MODERATION_NOTE_REQUIRED",
      "LISTING_NOT_MODERATABLE",
      "CANNOT_REPORT_OWN_LISTING",
      "LISTING_NOT_REPORTABLE",
      "DUPLICATE_REPORT",
      "REPORT_NOT_FOUND",
      "NO_OPEN_REPORTS",
    ] as const;

    for (const code of codes) {
      const err = parseProblemDetails(400, {
        success: false,
        requestId: `req-${code}`,
        error: {
          code,
          message: `Raw English ${code}`,
        },
      });
      const enMsg = getUserFriendlyErrorMessage(err, "en");
      const arMsg = getUserFriendlyErrorMessage(err, "ar");
      expect(enMsg).not.toContain("Raw English");
      expect(arMsg).not.toContain("Raw English");
      expect(arMsg.length).toBeGreaterThan(0);
    }
  });
});
