import { describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get, post },
  authHttpClient: { post },
}));
vi.mock("@/lib/analytics", () => ({ getAttribution: () => undefined }));

import { authApi } from "@/features/auth/api/auth-api";
import { LEGAL_VERSION } from "@/content/legal/meta";

describe("accepted terms version", () => {
  it("prefers the version from the public config", async () => {
    get.mockResolvedValue({ termsVersion: "2027-03-01" });
    await authApi.googleLogin("token");
    await authApi.acceptTerms();

    expect(post.mock.calls[0]?.[1].acceptedTermsVersion).toBe("2027-03-01");
    expect(post.mock.calls[1]?.[1]).toEqual({ version: "2027-03-01" });
    post.mockClear();
  });

  it("falls back to the built-in version when the config fails", async () => {
    get.mockRejectedValue(new Error("offline"));
    await authApi.register({
      fullName: "A",
      email: "a@b.eg",
      password: "x",
      phoneNumber: "01012345678",
      accountType: "Individual",
    });
    await authApi.googleLogin("token");

    expect(post.mock.calls.map(([, body]) => body.acceptedTermsVersion)).toEqual(
      [LEGAL_VERSION, LEGAL_VERSION]
    );
  });
});
