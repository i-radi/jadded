import { beforeEach, describe, expect, it, vi } from "vitest";

const postMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: vi.fn(),
    post: (...args: unknown[]) => postMock(...args),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false },
}));

import { listingsApi } from "@/features/listings/api/listings-api";

describe("listingsApi.boostListing", () => {
  beforeEach(() => {
    postMock.mockReset().mockResolvedValue({
      listingId: "l1",
      isFeatured: true,
      featuredUntil: "2026-12-31T12:00:00Z",
      boostsRemaining: 2,
    });
  });

  it("posts to /listings/{id}/boost without a body and returns the boost result", async () => {
    const result = await listingsApi.boostListing("l1");
    expect(postMock).toHaveBeenCalledWith("/listings/l1/boost");
    expect(result.boostsRemaining).toBe(2);
    expect(result.featuredUntil).toBe("2026-12-31T12:00:00Z");
  });
});
