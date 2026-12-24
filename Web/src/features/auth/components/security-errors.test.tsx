import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const postMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  authHttpClient: {
    get: vi.fn(),
    post: (...args: unknown[]) => postMock(...args),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import { RegisterForm } from "@/features/auth/components/register-form";
import { AppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { ar, en } from "@/lib/i18n";

const apiError = (status: number, apiCode: string, seconds?: number) =>
  new AppError({
    message: "raw",
    code: status === 429 ? "RATE_LIMITED" : "CONFLICT",
    apiCode,
    status,
    retryAfterSeconds: seconds,
  });

describe("STORY-056 error messages", () => {
  it("rounds the lock up to whole minutes", () => {
    const error = apiError(429, "TOO_MANY_ATTEMPTS", 61);
    expect(getUserFriendlyErrorMessage(error, "en")).toBe(
      en["err.tooManyAttempts"].replace("{minutes}", "2")
    );
    expect(
      getUserFriendlyErrorMessage(apiError(429, "TOO_MANY_ATTEMPTS"), "ar")
    ).toBe(ar["err.tooManyAttemptsGeneric"]);
  });

  it.each([
    ["PHONE_ALREADY_IN_USE", "err.phoneAlreadyInUse"],
    ["REAUTH_REQUIRED", "err.reauthRequired"],
    ["REAUTH_FAILED", "err.reauthFailed"],
    ["ADMIN_SELF_DELETE_NOT_ALLOWED", "err.adminSelfDelete"],
    ["PRIVATE_STORAGE_UNCONFIGURED", "err.privateStorageUnconfigured"],
  ] as const)("localises %s", (code, key) => {
    expect(getUserFriendlyErrorMessage(apiError(409, code), "ar")).toBe(
      ar[key]
    );
  });

  it("puts a taken phone number on the register phone field", async () => {
    postMock.mockRejectedValue(apiError(409, "PHONE_ALREADY_IN_USE"));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RegisterForm />
      </QueryClientProvider>
    );
    const fill = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fill(ar["auth.fullName"], "Ahmed Ali");
    fill(ar["auth.email"], "a@b.eg");
    fill(ar["auth.phone"], "01012345678");
    fill(ar["auth.password"], "StrongPass1");
    fill(ar["auth.confirmPassword"], "StrongPass1");
    fireEvent.click(
      screen.getByRole("button", { name: ar["auth.createAccountBtn"] })
    );

    expect(
      await screen.findByText(ar["err.phoneAlreadyInUse"])
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText(ar["auth.phone"])).toHaveFocus();
  });
});
