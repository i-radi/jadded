import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/http-client";

describe("http client language header", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(["ar", "en"] as const)("sends the page language %s", async (language) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    document.documentElement.lang = language;

    await apiClient.get("/anything");

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).get("Accept-Language")).toBe(language);
  });
});
