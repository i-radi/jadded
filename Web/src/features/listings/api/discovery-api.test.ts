import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discoveryApi } from "@/features/listings/api/discovery-api";
import { isAppError } from "@/lib/errors/app-error";
import {
  getContactRevealErrorMessage,
  isAuthRequiredError,
} from "@/features/listings/hooks/use-discovery";
import { createTranslator } from "@/lib/i18n";

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

describe("discoveryApi (frozen Sprint 6 contract)", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function lastCall() {
    const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
    return { url: new URL(String(url), "http://localhost"), init };
  }

  it("GET /listings sends only the chosen filters and unwraps the envelope", async () => {
    const page = { items: [], page: 1, pageSize: 20, totalCount: 0 };
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true, data: page }));

    const result = await discoveryApi.listFeed({
      districtId: "d1",
      radiusKm: 0,
      individualsOnly: true,
      condition: "NeedsMaintenance",
      search: "fridge",
      sort: "price_desc",
      page: 2,
      pageSize: 20,
    });

    const { url, init } = lastCall();
    expect(init?.method).toBe("GET");
    expect(url.pathname).toBe("/api/proxy/listings");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      districtId: "d1",
      radiusKm: "0",
      individualsOnly: "true",
      condition: "NeedsMaintenance",
      search: "fridge",
      sort: "price_desc",
      page: "2",
      pageSize: "20",
    });
    expect(result).toEqual(page);
  });

  it("GET /listings never sends a radius without an origin district", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: { items: [], page: 1, pageSize: 20, totalCount: 0 },
      })
    );

    await discoveryApi.listFeed({
      governorateId: "g1",
      radiusKm: 10,
      page: 1,
      pageSize: 20,
    });

    const { url } = lastCall();
    expect(url.searchParams.has("radiusKm")).toBe(false);
    expect(url.searchParams.has("individualsOnly")).toBe(false);
    expect(url.searchParams.get("governorateId")).toBe("g1");
  });

  it("GET /listings/{id} maps a 404 to LISTING_NOT_FOUND", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(404, {
        success: false,
        error: { code: "LISTING_NOT_FOUND", message: "Listing not found." },
      })
    );

    const error = await discoveryApi.getPublicListing("abc").catch((e) => e);
    expect(lastCall().url.pathname).toBe("/api/proxy/listings/abc");
    expect(isAppError(error) && error.status).toBe(404);
    expect(isAppError(error) && error.apiCode).toBe("LISTING_NOT_FOUND");
  });

  it("POST contact-reveal sends the channel and returns the phone + WhatsApp URL", async () => {
    const data = {
      channel: "whatsapp",
      phoneNumber: "+201012345678",
      whatsAppUrl: "https://wa.me/201012345678?text=hi",
    };
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true, data }));

    const result = await discoveryApi.revealContact("abc", "whatsapp");

    const { url, init } = lastCall();
    expect(init?.method).toBe("POST");
    expect(url.pathname).toBe("/api/proxy/listings/abc/contact-reveal");
    expect(JSON.parse(String(init?.body))).toEqual({ channel: "whatsapp" });
    expect(result).toEqual(data);
  });

  it("favorites: list, add (POST) and remove (DELETE 204)", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: true,
        data: { items: [], page: 1, pageSize: 20, totalCount: 0 },
      })
    );
    await discoveryApi.listFavorites({ page: 3 });
    expect(lastCall().url.pathname).toBe("/api/proxy/favorites");
    expect(lastCall().url.searchParams.get("page")).toBe("3");
    expect(lastCall().url.searchParams.get("pageSize")).toBe("20");

    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: true,
        data: { listingId: "abc", isFavorite: true },
      })
    );
    await expect(discoveryApi.addFavorite("abc")).resolves.toEqual({
      listingId: "abc",
      isFavorite: true,
    });
    expect(lastCall().init?.method).toBe("POST");
    expect(lastCall().url.pathname).toBe("/api/proxy/favorites/abc");

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(discoveryApi.removeFavorite("abc")).resolves.toBeUndefined();
    expect(lastCall().init?.method).toBe("DELETE");
    expect(lastCall().url.pathname).toBe("/api/proxy/favorites/abc");
  });

  describe("contact-reveal error handling", () => {
    const t = createTranslator("en");

    async function revealError(response: Response) {
      fetchMock.mockResolvedValue(response);
      return discoveryApi.revealContact("abc", "phone").catch((e) => e);
    }

    it("401 CONTACT_AUTH_REQUIRED means redirect to login (no message)", async () => {
      const error = await revealError(
        jsonResponse(401, {
          success: false,
          error: { code: "CONTACT_AUTH_REQUIRED", message: "Sign in." },
        })
      );
      expect(isAuthRequiredError(error)).toBe(true);
      expect(getContactRevealErrorMessage(error, t, "en")).toBeNull();
    });

    it("409 SELLER_CONTACT_UNAVAILABLE has its own message", async () => {
      const error = await revealError(
        jsonResponse(409, {
          success: false,
          error: { code: "SELLER_CONTACT_UNAVAILABLE", message: "No phone." },
        })
      );
      expect(isAuthRequiredError(error)).toBe(false);
      expect(getContactRevealErrorMessage(error, t, "en")).toBe(
        t("err.sellerContactUnavailable")
      );
    });

    it("429 uses Retry-After when present", async () => {
      const withRetry = await revealError(
        jsonResponse(
          429,
          { success: false, error: { code: "RATE_LIMITED", message: "Slow." } },
          { "retry-after": "1500" }
        )
      );
      expect(getContactRevealErrorMessage(withRetry, t, "en")).toBe(
        t("err.contactRateLimitedRetry").replace("{minutes}", "25")
      );

      const withoutRetry = await revealError(
        jsonResponse(429, {
          success: false,
          error: { code: "RATE_LIMITED", message: "Slow." },
        })
      );
      expect(getContactRevealErrorMessage(withoutRetry, t, "ar")).toBe(
        t("err.contactRateLimited")
      );
    });
  });
});
