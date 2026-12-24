import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const postMock = vi.fn();
const getMock = vi.fn();
const pushMock = vi.fn();
const toastSuccess = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  authHttpClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: { success: (...args: unknown[]) => toastSuccess(...args), error: vi.fn() },
}));

import { AccountSettingsPanel } from "@/features/auth/components/account-settings-panel";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { AppError } from "@/lib/errors/app-error";
import { ar } from "@/lib/i18n";

function renderWithClient(node: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  );
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("password flows", () => {
  beforeEach(() => {
    postMock.mockReset();
    getMock.mockReset();
    pushMock.mockReset();
    toastSuccess.mockReset();
  });

  it("forgot form shows the neutral confirmation and carries the email on", async () => {
    postMock.mockResolvedValue({ sent: true, cooldownSeconds: 60 });
    renderWithClient(<ForgotPasswordForm />);

    type(ar["auth.email"], "buyer@jadded.eg");
    fireEvent.click(screen.getByRole("button", { name: ar["auth.sendCodeBtn"] }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith(
        "/reset-password?email=buyer%40jadded.eg&cooldown=60"
      )
    );
    expect(toastSuccess).toHaveBeenCalledWith(ar["auth.resetCodeSentNeutral"]);
  });

  it("reset form maps OTP_INVALID_OR_EXPIRED to a friendly message", async () => {
    postMock.mockRejectedValue(
      new AppError({
        message: "Invalid or expired verification code.",
        code: "BAD_REQUEST",
        apiCode: "OTP_INVALID_OR_EXPIRED",
        status: 400,
      })
    );
    renderWithClient(<ResetPasswordForm />);

    type(ar["auth.email"], "buyer@jadded.eg");
    type(ar["auth.otpCode"], "000000");
    type(ar["auth.newPassword"], "NewPass123");
    type(ar["auth.confirmPassword"], "NewPass123");
    fireEvent.click(screen.getByRole("button", { name: ar["auth.resetBtn"] }));

    expect(
      await screen.findByText(ar["err.otpInvalidOrExpired"])
    ).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it.each([
    [false, "account.setPasswordBtn", "account.changePasswordBtn"],
    [true, "account.changePasswordBtn", "account.setPasswordBtn"],
  ] as const)(
    "account panel with hasPassword=%s shows %s",
    async (hasPassword, shown, hidden) => {
      getMock.mockResolvedValue({
        user: {
          id: "u-1",
          fullName: "Ahmed Ali",
          email: "ahmed@example.com",
          roles: ["User"],
          hasPassword,
        },
      });
      renderWithClient(<AccountSettingsPanel />);

      expect(await screen.findByText(ar[shown])).toBeInTheDocument();
      expect(screen.queryByText(ar[hidden])).not.toBeInTheDocument();
    }
  );
});
