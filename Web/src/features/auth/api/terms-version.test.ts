import { describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/http-client", () => ({
  apiClient: {},
  authHttpClient: { post },
}));
vi.mock("@/lib/analytics", () => ({ getAttribution: () => undefined }));

import { authApi } from "@/features/auth/api/auth-api";
import { LEGAL_VERSION } from "@/content/legal/meta";

describe("accepted terms version", () => {
  it("is sent on register and Google sign-in", async () => {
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
