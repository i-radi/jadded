import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const postMock = vi.fn();
const pushMock = vi.fn();
const mockEnv = vi.hoisted(() => ({
  NEXT_PUBLIC_GOOGLE_CLIENT_ID: undefined as string | undefined,
}));

vi.mock("@/config/env", () => ({ env: mockEnv }));
vi.mock("@/features/auth/components/google-identity-button", () => ({
  GoogleIdentityButton: ({
    onCredential,
  }: {
    onCredential: (token: string) => void;
  }) => (
    <button type="button" onClick={() => onCredential("fresh-token")}>
      google
    </button>
  ),
}));
vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  authHttpClient: {
    get: vi.fn(),
    post: (...args: unknown[]) => postMock(...args),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { DeleteAccountCard } from "@/features/auth/components/delete-account-card";
import { AppError } from "@/lib/errors/app-error";
import { ar } from "@/lib/i18n";

function open(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
  fireEvent.click(
    screen.getByRole("button", { name: ar["account.deleteBtn"] })
  );
}

const confirm = () =>
  fireEvent.click(
    screen.getByRole("button", { name: ar["account.deleteConfirm"] })
  );

const enterPassword = (value: string) =>
  fireEvent.change(
    screen.getByLabelText(ar["account.deletePasswordLabel"]),
    { target: { value } }
  );

describe("DeleteAccountCard", () => {
  beforeEach(() => {
    postMock.mockReset();
    pushMock.mockReset();
    mockEnv.NEXT_PUBLIC_GOOGLE_CLIENT_ID = undefined;
  });

  it("needs the password before anything is sent", async () => {
    open(<DeleteAccountCard email="a@b.eg" hasPassword />);
    confirm();

    expect(
      await screen.findByText(ar["val.currentPasswordRequired"])
    ).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
  });

  it("sends the password and leaves on success", async () => {
    postMock.mockResolvedValue({ success: true });
    open(<DeleteAccountCard email="a@b.eg" hasPassword />);
    enterPassword("StrongPass1");
    confirm();

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/login"));
    expect(postMock).toHaveBeenCalledWith(
      "/delete-account",
      { password: "StrongPass1" },
      { headers: { "Accept-Language": "ar" } }
    );
  });

  it("shows the lock time in minutes", async () => {
    postMock.mockRejectedValue(
      new AppError({
        message: "locked",
        code: "RATE_LIMITED",
        apiCode: "TOO_MANY_ATTEMPTS",
        status: 429,
        retryAfterSeconds: 240,
      })
    );
    open(<DeleteAccountCard email="a@b.eg" hasPassword />);
    enterPassword("wrong");
    confirm();

    expect(
      await screen.findByText(ar["err.tooManyAttempts"].replace("{minutes}", "4"))
    ).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("re-confirms a social-only account with a Google token", async () => {
    mockEnv.NEXT_PUBLIC_GOOGLE_CLIENT_ID = "client";
    postMock.mockResolvedValue({ success: true });
    open(<DeleteAccountCard email="a@b.eg" hasPassword={false} />);
    expect(
      screen.queryByLabelText(ar["account.deletePasswordLabel"])
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "google" }));

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        "/delete-account",
        { provider: "google", idToken: "fresh-token" },
        expect.anything()
      )
    );
  });

  it("offers Google only to accounts linked to it", () => {
    mockEnv.NEXT_PUBLIC_GOOGLE_CLIENT_ID = "client";
    open(
      <DeleteAccountCard
        email="a@b.eg"
        hasPassword={false}
        linkedProviders={["apple"]}
      />
    );

    expect(
      screen.queryByRole("button", { name: "google" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(ar["account.deleteAppleHint"], { exact: false })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: ar["account.setPasswordBtn"] })
    ).toBeInTheDocument();
  });

  it("offers Google to a linked account", () => {
    mockEnv.NEXT_PUBLIC_GOOGLE_CLIENT_ID = "client";
    open(
      <DeleteAccountCard
        email="a@b.eg"
        hasPassword={false}
        linkedProviders={["apple", "google"]}
      />
    );

    expect(screen.getByRole("button", { name: "google" })).toBeInTheDocument();
  });

  it("offers setting a password when Google is not available", () => {
    open(<DeleteAccountCard email="a@b.eg" hasPassword={false} />);

    expect(
      screen.queryByRole("button", { name: "google" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: ar["account.setPasswordBtn"] })
    ).toHaveAttribute(
      "href",
      "/forgot-password?email=a%40b.eg&intent=set-password"
    );
  });
});
