import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn();
const postMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
  },
}));

vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false },
}));

import { MyListingsView } from "@/features/listings/components/my-listings-view";
import { ar } from "@/lib/i18n";
import type { SellerListingSummary } from "@/features/listings/types";

const base: SellerListingSummary = {
  id: "a",
  title: "Fridge",
  priceEgp: 1000,
  condition: "UsedGood",
  status: "Approved",
  categoryNameAr: "ثلاجات",
  categoryNameEn: "Refrigerators",
  districtNameAr: "سموحة",
  districtNameEn: "Smouha",
  coverPhotoUrl: null,
  createdAt: "2026-01-01T00:00:00Z",
};

function renderWith(item: SellerListingSummary) {
  getMock.mockImplementation((path: string) =>
    Promise.resolve(
      path === "/listings/mine"
        ? { items: [item], page: 1, pageSize: 12, totalCount: 1, totalPages: 1 }
        : path === "/listings/quota"
          ? { activeListingsCount: 0, maxActiveListings: 5, remainingSlots: 5 }
          : { paidPlansEnabled: false }
    )
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MyListingsView />
    </QueryClientProvider>
  );
}

const button = (name: string) => screen.queryByRole("button", { name });
const link = (name: string) => screen.queryByRole("link", { name });

describe("MyListingsView seller actions", () => {
  afterEach(() => {
    cleanup();
    getMock.mockReset();
    postMock.mockReset();
  });

  it("renews an Approved listing that is past expiry and refreshes quota", async () => {
    postMock.mockResolvedValue({});
    renderWith({ ...base, expiresAt: "2020-01-01T00:00:00Z", canRenew: true });

    const renew = await screen.findByRole("button", { name: ar["listings.renewBtn"] });
    expect(screen.getByText(ar["listings.expiredOn"], { exact: false })).toBeTruthy();
    expect(link(ar["listings.editBtn"])).toBeNull();
    expect(button(ar["listings.markSoldBtn"])).toBeNull();

    const quotaCalls = () =>
      getMock.mock.calls.filter(([path]) => path === "/listings/quota").length;
    const before = quotaCalls();
    fireEvent.click(renew);
    await waitFor(() => expect(postMock).toHaveBeenCalledWith("/listings/a/renew"));
    await waitFor(() => expect(quotaCalls()).toBeGreaterThan(before));
  });

  it("offers reactivation from the flag", async () => {
    postMock.mockResolvedValue({});
    renderWith({ ...base, status: "Sold", canReactivate: true });
    fireEvent.click(
      await screen.findByRole("button", { name: ar["listings.reactivateBtn"] })
    );
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith("/listings/a/reactivate")
    );
  });

  it("shows edit-and-resubmit and the note only when the API allows it", async () => {
    renderWith({ ...base, status: "Rejected", moderationNote: "blurry", canResubmit: true });
    expect(await screen.findByText("blurry")).toBeTruthy();
    expect(link(ar["listings.editResubmitBtn"])?.getAttribute("href")).toBe(
      "/my-listings/a/edit"
    );
    cleanup();

    renderWith({ ...base, status: "Rejected", canResubmit: false });
    await screen.findByText("Fridge");
    expect(link(ar["listings.editResubmitBtn"])).toBeNull();
    expect(link(ar["listings.editBtn"])).toBeNull();
  });
});
