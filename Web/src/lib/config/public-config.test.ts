import { beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: (...args: unknown[]) => getMock(...args) },
}));

vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false },
}));

import {
  FALLBACK_PUBLIC_CONFIG,
  fetchPublicConfig,
  normalizePublicConfig,
} from "@/lib/config/public-config";

describe("public config", () => {
  beforeEach(() => getMock.mockReset());

  it("treats a missing or malformed payload as paid plans disabled", () => {
    expect(normalizePublicConfig(undefined)).toEqual(FALLBACK_PUBLIC_CONFIG);
    expect(normalizePublicConfig("<html>")).toEqual(FALLBACK_PUBLIC_CONFIG);
    expect(
      normalizePublicConfig({ paidPlansEnabled: "true" }).paidPlansEnabled
    ).toBe(false);
  });

  it("reads the frozen contract", async () => {
    getMock.mockResolvedValue({
      paidPlansEnabled: true,
      individualsOnlyDefault: true,
      freeLimitIndividual: 7,
      freeLimitMerchant: 2,
      freeDurationDays: 45,
    });
    await expect(fetchPublicConfig()).resolves.toMatchObject({
      paidPlansEnabled: true,
      individualsOnlyDefault: true,
      freeLimitIndividual: 7,
    });
    expect(getMock).toHaveBeenCalledWith("/config/public");
  });
});
