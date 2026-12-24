import { describe, expect, it, vi } from "vitest";

const getMock = vi.fn().mockResolvedValue({ items: [] });
const postMock = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
  },
}));

vi.mock("@/config/env", () => ({ env: { NEXT_PUBLIC_DEMO_MODE: false } }));

import { adminModerationApi } from "@/features/admin-moderation/api/admin-moderation-api";

const params = { page: 1, pageSize: 20, filters: [] };

describe("admin listings API", () => {
  it("sends status as its own query parameter, only when chosen", async () => {
    await adminModerationApi.listListingsPaged(params, "Expired");
    await adminModerationApi.listListingsPaged(params);

    expect(getMock.mock.calls[0]?.[0]).toBe("/admin/listings/paged");
    expect(getMock.mock.calls[0]?.[1].query).toMatchObject({ status: "Expired" });
    expect(getMock.mock.calls[0]?.[1].query["filters[0].field"]).toBeUndefined();
    expect(getMock.mock.calls[1]?.[1].query.status).toBeUndefined();
    expect(getMock.mock.calls[1]?.[1].query.sortBy).toBeUndefined();
  });

  it("posts the takedown reason", async () => {
    await adminModerationApi.takedownListing("abc", "Stolen photos");
    expect(postMock).toHaveBeenCalledWith("/admin/listings/abc/takedown", {
      reason: "Stolen photos",
    });
  });
});
