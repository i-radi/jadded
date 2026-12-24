import { beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn();
const postMock = vi.fn();
const putMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
    put: (...args: unknown[]) => putMock(...args),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false },
}));

import {
  adminPaymentsApi,
  toManualProofsQuery,
} from "@/features/admin-payments/api/admin-payments-api";

const baseParams = { page: 2, pageSize: 20, filters: [] };

describe("toManualProofsQuery", () => {
  it("maps table state to the flat page/pageSize/status/search query", () => {
    expect(
      toManualProofsQuery({
        ...baseParams,
        search: "  IPN-77 ",
        sortBy: "createdAt",
        sortDir: "desc",
        filters: [{ field: "status", operator: "eq", value: "Pending" }],
      })
    ).toEqual({ page: 2, pageSize: 20, status: "Pending", search: "IPN-77" });
  });

  it("omits status and search when unset or unknown, and never sends sort", () => {
    const query = toManualProofsQuery({
      ...baseParams,
      search: "   ",
      sortBy: "amountEgp",
      filters: [{ field: "status", operator: "eq", value: "Bogus" }],
    });
    expect(query).toEqual({
      page: 2,
      pageSize: 20,
      status: undefined,
      search: undefined,
    });
    expect(query).not.toHaveProperty("sortBy");
  });
});

describe("adminPaymentsApi", () => {
  beforeEach(() => {
    getMock.mockReset().mockResolvedValue({ items: [], totalCount: 0 });
    postMock.mockReset().mockResolvedValue(undefined);
    putMock.mockReset().mockResolvedValue(undefined);
  });

  it("lists proofs from /admin/payments/manual with the flat query", async () => {
    await adminPaymentsApi.listManualProofs({
      ...baseParams,
      filters: [{ field: "status", operator: "eq", value: "Rejected" }],
    });
    expect(getMock).toHaveBeenCalledWith("/admin/payments/manual", {
      query: { page: 2, pageSize: 20, status: "Rejected", search: undefined },
    });
  });

  it("approves with an optional trimmed note", async () => {
    await adminPaymentsApi.approveProof("p1", "  ok ");
    await adminPaymentsApi.approveProof("p2");
    expect(postMock.mock.calls).toEqual([
      ["/admin/payments/manual/p1/approve", { note: "ok" }],
      ["/admin/payments/manual/p2/approve", {}],
    ]);
  });

  it("rejects with a trimmed reason", async () => {
    await adminPaymentsApi.rejectProof("p1", "  amount mismatch ");
    expect(postMock).toHaveBeenCalledWith("/admin/payments/manual/p1/reject", {
      reason: "amount mismatch",
    });
  });

  it("reads and writes payment settings", async () => {
    const settings = {
      instaPayAddress: "jadded@instapay",
      instaPayBeneficiary: "Jadded",
      vodafoneCashNumber: "01000000000",
      manualReviewSlaTextAr: "خلال ٢–١٢ ساعة",
      manualReviewSlaTextEn: "Within 2–12 hours",
    };
    await adminPaymentsApi.getPaymentSettings();
    const saved = await adminPaymentsApi.updatePaymentSettings(settings);

    expect(getMock).toHaveBeenCalledWith("/admin/settings/payments");
    expect(putMock).toHaveBeenCalledWith("/admin/settings/payments", settings);
    // Falls back to the submitted body when the API answers without one.
    expect(saved).toEqual(settings);
  });
});
