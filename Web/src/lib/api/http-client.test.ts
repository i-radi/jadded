import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/http-client";
import { useUiStore } from "@/stores/ui-store";

describe("http client language header", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["rtl", "ar"],
    ["ltr", "en"],
  ] as const)("sends the UI language for %s", async (dir, language) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    useUiStore.setState({ dir });

    await apiClient.get("/anything");

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).get("Accept-Language")).toBe(language);
  });
});
