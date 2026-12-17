import { describe, expect, it } from "vitest";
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
});
