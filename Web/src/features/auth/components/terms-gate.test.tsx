import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const nav = vi.hoisted(() => ({ pathname: "/" }));
const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  authGet: vi.fn(),
  authPost: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: api.get, post: api.post },
  authHttpClient: { get: api.authGet, post: api.authPost },
}));

import { TermsGate } from "@/features/auth/components/terms-gate";
import { LEGAL_VERSION } from "@/content/legal/meta";
import { AppError } from "@/lib/errors/app-error";
import { ar } from "@/lib/i18n";

const user = { id: "u-1", fullName: "A", email: "a@b.eg", roles: ["User"] };

function renderGate() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TermsGate />
    </QueryClientProvider>
  );
}

describe("terms gate (R55)", () => {
  beforeEach(() => {
    nav.pathname = "/";
    api.post.mockReset();
    api.authPost.mockReset().mockResolvedValue({ success: true });
    api.authGet
      .mockReset()
      .mockResolvedValue({ user: { ...user, requiresTermsAcceptance: true } });
  });

  it("accepts the current version and closes", async () => {
    api.post.mockResolvedValue({ ...user, requiresTermsAcceptance: false });
    api.authGet
      .mockResolvedValueOnce({
        user: { ...user, requiresTermsAcceptance: true },
      })
      .mockResolvedValue({ user });
    renderGate();

    fireEvent.click(
      await screen.findByRole("button", { name: ar["terms.gateAccept"] })
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(api.post).toHaveBeenCalledWith("/auth/terms/accept", {
      version: LEGAL_VERSION,
    });
  });

  it("explains an outdated version and stays open", async () => {
    api.post.mockRejectedValue(
      new AppError({
        message: "raw",
        code: "CONFLICT",
        apiCode: "TERMS_VERSION_OUTDATED",
        status: 409,
      })
    );
    renderGate();

    fireEvent.click(
      await screen.findByRole("button", { name: ar["terms.gateAccept"] })
    );

    expect(await screen.findByText(ar["err.termsOutdated"])).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("offers to log out", async () => {
    renderGate();

    fireEvent.click(
      await screen.findByRole("button", { name: ar["terms.gateLogout"] })
    );

    await waitFor(() => expect(api.authPost).toHaveBeenCalledWith("/logout"));
  });

  it.each(["/terms", "/privacy", "/delete-account", "/en/terms"])(
    "stays away on %s",
    async (pathname) => {
      nav.pathname = pathname;
      renderGate();
      await waitFor(() => expect(api.authGet).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    }
  );

  it("stays closed when the acceptance is current", async () => {
    api.authGet.mockResolvedValue({ user });
    renderGate();
    await waitFor(() => expect(api.authGet).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
