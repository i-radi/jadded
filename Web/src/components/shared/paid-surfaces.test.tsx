import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: (...args: unknown[]) => getMock(...args) },
}));

vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false },
}));

import { SiteFooter } from "@/components/shared/site-footer";
import { SiteHeaderNav } from "@/components/shared/site-header-nav";

function renderChrome() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <SiteHeaderNav />
      <SiteFooter />
    </QueryClientProvider>
  );
}

const pricingLinks = () =>
  screen
    .queryAllByRole("link")
    .filter((link) => link.getAttribute("href") === "/pricing");

describe("paid surfaces in the site chrome", () => {
  afterEach(() => {
    cleanup();
    getMock.mockReset();
  });

  it("hides pricing links when the config request fails", async () => {
    getMock.mockRejectedValue(new Error("offline"));
    renderChrome();
    expect(pricingLinks()).toHaveLength(0);
    await waitFor(() => expect(getMock).toHaveBeenCalled());
    expect(pricingLinks()).toHaveLength(0);
  });

  it("shows pricing links once paid plans are enabled", async () => {
    getMock.mockResolvedValue({ paidPlansEnabled: true });
    renderChrome();
    await waitFor(() => expect(pricingLinks()).toHaveLength(2));
  });
});
