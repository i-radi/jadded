// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({
  access: undefined as string | undefined,
  refresh: undefined as string | undefined,
}));
const getMock = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/config/env", () => ({
  env: { API_BASE_URL: "http://api.test/api", API_TIMEOUT_MS: 1000 },
}));
vi.mock("@/lib/api/http-client", () => ({
  apiClient: {},
  createHttpClient: () => ({ get: getMock }),
}));
vi.mock("@/lib/auth/session", () => ({
  getAccessToken: async () => jar.access,
  getRefreshToken: async () => jar.refresh,
}));

import { getViewerFeed } from "@/features/listings/api/seo-server";

const query = { page: 1, pageSize: 24, categoryId: "c" };
const sentHeaders = () => getMock.mock.calls[0]?.[1].headers;

describe("server-side feed (R61)", () => {
  beforeEach(() => {
    jar.access = undefined;
    jar.refresh = undefined;
    getMock.mockReset().mockResolvedValue({ items: [] });
  });

  it("never sends a token on the cached guest path", async () => {
    await getViewerFeed(query, "ar");

    expect(sentHeaders()).toEqual({ "Accept-Language": "ar" });
  });

  it("sends the member's token", async () => {
    jar.access = "jwt";

    await getViewerFeed(query, "ar");

    expect(sentHeaders().Authorization).toBe("Bearer jwt");
  });

  it("leaves a lapsed session to the browser", async () => {
    jar.refresh = "refresh";

    expect(await getViewerFeed(query, "ar")).toBeUndefined();
    expect(getMock).not.toHaveBeenCalled();
  });
});
