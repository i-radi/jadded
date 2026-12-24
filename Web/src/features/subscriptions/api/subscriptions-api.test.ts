import { beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn();
const postMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false },
}));

import { subscriptionsApi } from "@/features/subscriptions/api/subscriptions-api";

describe("subscriptionsApi (Sprint 7 contract)", () => {
  beforeEach(() => {
    getMock.mockReset().mockResolvedValue({});
    postMock.mockReset().mockResolvedValue({});
  });

  it("reads plans, payment options and my subscription from the contract routes", async () => {
    await subscriptionsApi.getPlans();
    await subscriptionsApi.getPaymentOptions();
    await subscriptionsApi.getMySubscription();

    expect(getMock.mock.calls.map((call) => call[0])).toEqual([
      "/subscriptions/plans",
      "/subscriptions/payment-options",
      "/subscriptions/me",
    ]);
  });

  it("polls a single subscription by id", async () => {
    await subscriptionsApi.getSubscriptionStatus(
      "3f2504e0-4f89-11d3-9a0c-0305e82c3301"
    );
    expect(getMock).toHaveBeenCalledWith(
      "/subscriptions/3f2504e0-4f89-11d3-9a0c-0305e82c3301"
    );
  });

  it("starts an online checkout with planCode and provider", async () => {
    await subscriptionsApi.checkout({
      planCode: "home_refresh",
      provider: "Paymob",
    });
    expect(postMock).toHaveBeenCalledWith("/subscriptions/checkout", {
      planCode: "home_refresh",
      provider: "Paymob",
    });
  });

  it("uploads the proof screenshot as a single multipart `file` part", async () => {
    const file = new File(["x"], "proof.png", { type: "image/png" });
    await subscriptionsApi.uploadProofScreenshot(file);

    const [path, body] = postMock.mock.calls[0] as [string, FormData];
    expect(path).toBe("/subscriptions/manual-proof/screenshot");
    expect(body).toBeInstanceOf(FormData);
    expect(body.getAll("file")).toHaveLength(1);
    expect((body.get("file") as File).name).toBe("proof.png");
  });

  it("submits the manual proof body unchanged (amount is set server-side)", async () => {
    const payload = {
      planCode: "tawdeeb",
      method: "InstaPay" as const,
      referenceNumber: "IPN-1",
      screenshotStorageKey: "payment-proofs/u/abc.png",
      screenshotUrl: "/api/subscriptions/proofs/abc.png",
    };
    await subscriptionsApi.submitManualProof(payload);

    expect(postMock).toHaveBeenCalledWith(
      "/subscriptions/manual-proof",
      payload
    );
    expect(postMock.mock.calls[0]?.[1]).not.toHaveProperty("amountEgp");
  });
});
