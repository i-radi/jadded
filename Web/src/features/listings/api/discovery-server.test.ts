// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({
  access: undefined as string | undefined,
  refresh: undefined as string | undefined,
}));
const getMock = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({
  ...(await original<object>()),
  cache: <T,>(fn: T) => fn,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/root-params", () => ({ lang: async () => "en" }));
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

import { getPublicListingForRequest } from "@/features/listings/api/discovery-server";

describe("server-side listing read", () => {
  beforeEach(() => {
    jar.access = undefined;
    jar.refresh = undefined;
    getMock.mockReset().mockResolvedValue({ id: "l-1" });
  });

  it("does not ask as a guest when only the refresh cookie is left", async () => {
    jar.refresh = "refresh";

    expect(await getPublicListingForRequest("l-1")).toEqual({
      status: "needs-session",
    });
    expect(getMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a guest", undefined],
    ["a signed-in viewer", "access"],
  ])("reads the listing for %s", async (_name, access) => {
    jar.access = access;
    jar.refresh = access ? "refresh" : undefined;

    expect((await getPublicListingForRequest("l-1")).status).toBe("ok");
  });
});
