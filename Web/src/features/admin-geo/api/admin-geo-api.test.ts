import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminGeoApi } from "@/features/admin-geo/api/admin-geo-api";
import { isAppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { createTranslator } from "@/lib/i18n";

const body = {
  nameAr: "بهيج",
  nameEn: "Bahig",
  slug: "bahig",
  latitude: 30.933,
  longitude: 29.6,
  displayOrder: 9,
  isActive: true,
};

function jsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("adminGeoApi district create/update", () => {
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
    return {
      path: new URL(String(url), "http://localhost").pathname,
      method: init?.method,
      body: JSON.parse(String(init?.body)) as unknown,
    };
  }

  it("POSTs with governorateId and PUTs without it", async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse(201, { success: true, data: { id: "d1" } })
    );

    await adminGeoApi.createDistrict({ ...body, governorateId: "g1" });
    expect(lastCall()).toEqual({
      path: "/api/proxy/admin/geo/districts",
      method: "POST",
      body: { ...body, governorateId: "g1" },
    });

    await adminGeoApi.updateDistrict("d1", body);
    expect(lastCall()).toEqual({
      path: "/api/proxy/admin/geo/districts/d1",
      method: "PUT",
      body,
    });
  });

  it.each([
    [409, "DISTRICT_SLUG_DUPLICATE", "err.districtSlugDuplicate"],
    [422, "DISTRICT_COORDINATES_INVALID", "err.districtCoordinatesInvalid"],
  ] as const)("maps %s %s to friendly AR/EN text", async (status, code, key) => {
    fetchMock.mockResolvedValue(
      jsonResponse(status, {
        success: false,
        error: { code, message: "raw" },
      })
    );
    const error = await adminGeoApi.updateDistrict("d1", body).catch((e) => e);

    expect(isAppError(error) && error.apiCode).toBe(code);
    for (const lang of ["ar", "en"] as const) {
      expect(getUserFriendlyErrorMessage(error, lang)).toBe(
        createTranslator(lang)(key)
      );
    }
  });
});
