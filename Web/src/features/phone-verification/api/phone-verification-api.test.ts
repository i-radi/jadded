import { beforeEach, describe, expect, it, vi } from "vitest";

const postMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: vi.fn(),
    post: (...args: unknown[]) => postMock(...args),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false },
}));

import { phoneVerificationApi } from "@/features/phone-verification/api/phone-verification-api";

describe("phoneVerificationApi", () => {
  beforeEach(() => {
    postMock.mockReset().mockResolvedValue({});
  });

  it("sends the WhatsApp OTP without a body (the server uses the profile phone)", async () => {
    await phoneVerificationApi.sendOtp();
    expect(postMock).toHaveBeenCalledWith("/auth/whatsapp-otp/send");
  });

  it("verifies with { code }", async () => {
    await phoneVerificationApi.verifyOtp("123456");
    expect(postMock).toHaveBeenCalledWith("/auth/whatsapp-otp/verify", {
      code: "123456",
    });
  });
});
