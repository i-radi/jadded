// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const jar = vi.hoisted(() => new Map<string, string>());

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name) } : undefined,
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("@/config/env", () => ({
  env: {
    API_BASE_URL: "http://api.test/api",
    API_TIMEOUT_MS: 5000,
    AUTH_REFRESH_PATH: "/auth/refresh",
    BFF_CLIENT_IP_SECRET: "s".repeat(32),
    CLIENT_IP_XFF_HOPS: 1,
  },
}));

import { GET } from "@/app/api/proxy/[...path]/route";
import { resetRefreshCache } from "@/lib/auth/refresh";

const fetchMock = vi.fn();

const get = (headers: Record<string, string> = {}) =>
  GET(new NextRequest("http://localhost/api/proxy/listings", { headers }), {
    params: Promise.resolve({ path: ["listings"] }),
  });

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const newTokens = () =>
  json(200, {
    success: true,
    data: { accessToken: "new-access", refreshToken: "new-refresh" },
  });

/** 401 for the old token; `refresh` answers the refresh call. */
function upstream(refresh: () => Response) {
  fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
    if (url.endsWith("/auth/refresh")) return refresh();
    const token = new Headers(init.headers).get("Authorization");
    return token === "Bearer new-access"
      ? json(200, { ok: true })
      : json(401, {});
  });
}

const refreshCalls = () =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/auth/refresh"));

describe("BFF proxy — session refresh", () => {
  beforeEach(() => {
    jar.clear();
    jar.set("app_access_token", "old-access");
    jar.set("app_refresh_token", "old-refresh");
    fetchMock.mockReset();
    resetRefreshCache();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refreshes once for parallel 401s and gives all of them the new pair", async () => {
    upstream(newTokens);

    const responses = await Promise.all([get(), get(), get()]);

    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 200,
    ]);
    expect(refreshCalls()).toHaveLength(1);
    expect(jar.get("app_refresh_token")).toBe("new-refresh");
  });

  it("reuses the result for a late request that still has the old token", async () => {
    upstream(newTokens);
    await get();
    jar.set("app_access_token", "old-access");
    jar.set("app_refresh_token", "old-refresh");

    expect((await get()).status).toBe(200);
    expect(refreshCalls()).toHaveLength(1);
  });

  it.each([
    [409, "REFRESH_ALREADY_ROTATED"],
    [409, "CONCURRENCY_CONFLICT"],
    [429, "RATE_LIMITED"],
    [500, "INTERNAL_ERROR"],
  ])(
    "keeps the cookies and answers 503 when refresh returns %s %s",
    async (status, code) => {
      upstream(() => json(status, { success: false, error: { code } }));

      const response = await get();

      expect(response.status).toBe(503);
      expect(response.headers.get("Retry-After")).toBe("1");
      expect(jar.get("app_access_token")).toBe("old-access");
      expect(jar.get("app_refresh_token")).toBe("old-refresh");

      // A busy answer is not cached: the retry reaches the API again.
      await get();
      expect(refreshCalls()).toHaveLength(2);
    }
  );

  it("clears the cookies when the refresh token is rejected", async () => {
    upstream(() => json(401, { success: false }));

    expect((await get()).status).toBe(401);
    expect(jar.size).toBe(0);
  });

  it("refreshes before proxying when only the refresh cookie is left", async () => {
    jar.delete("app_access_token");
    upstream(newTokens);

    expect((await get()).status).toBe(200);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "http://api.test/api/auth/refresh",
      "http://api.test/api/listings",
    ]);
  });

  it("sends the real client IP and drops the browser's copies", async () => {
    upstream(newTokens);

    await get({
      "x-forwarded-for": "41.33.1.2",
      "x-client-ip": "6.6.6.6",
      "x-client-ip-secret": "guess",
    });

    for (const [, init] of fetchMock.mock.calls) {
      const headers = new Headers((init as RequestInit).headers);
      expect(headers.get("X-Client-IP")).toBe("41.33.1.2");
      expect(headers.get("X-Client-IP-Secret")).toBe("s".repeat(32));
    }
  });
});
