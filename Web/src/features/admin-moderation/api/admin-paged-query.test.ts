import { beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn().mockResolvedValue({
  items: [],
  page: 1,
  pageSize: 20,
  totalCount: 0,
  totalPages: 0,
});

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/config/env", () => ({
  env: {
    NEXT_PUBLIC_DEMO_MODE: false,
  },
}));

import { adminModerationApi } from "@/features/admin-moderation/api/admin-moderation-api";
import { adminUsersApi } from "@/features/admin-users/api/admin-users-api";
import { adminCategoriesApi } from "@/features/admin-categories/api/admin-categories-api";
import { adminGeoApi } from "@/features/admin-geo/api/admin-geo-api";
import { adminReportsApi } from "@/features/admin-reports/api/admin-reports-api";

describe("Admin paged API query serialization", () => {
  const params = {
    page: 2,
    pageSize: 25,
    search: "sofa",
    sortBy: "createdAt",
    sortDir: "asc" as const,
    filters: [],
  };

  beforeEach(() => {
    getMock.mockClear();
  });

  it("passes serialized query object instead of [object Object] for all 5 admin APIs", async () => {
    await adminModerationApi.listModerationQueuePaged(params);
    await adminUsersApi.listPaged(params);
    await adminCategoriesApi.listCategoriesPaged(params);
    await adminGeoApi.listGovernoratesPaged(params);
    await adminReportsApi.listReportsPaged(params);

    const expectedPaths = [
      "/admin/listings/moderation/paged",
      "/admin/users/paged",
      "/admin/categories/paged",
      "/admin/geo/governorates/paged",
      "/admin/reports/paged",
    ];

    expect(getMock).toHaveBeenCalledTimes(5);
    expectedPaths.forEach((path, index) => {
      const [calledPath, options] = getMock.mock.calls[index] as [
        string,
        { query?: Record<string, unknown> },
      ];
      expect(calledPath).toBe(path);
      expect(calledPath).not.toContain("[object Object]");
      expect(options?.query).toEqual(
        expect.objectContaining({
          page: 2,
          pageSize: 25,
          search: "sofa",
          sortBy: "createdAt",
          sortDir: "asc",
        })
      );
    });
  });
});
