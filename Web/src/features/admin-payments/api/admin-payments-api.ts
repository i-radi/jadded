import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import {
  applyClientSideQuery,
  type DataTableQueryParams,
} from "@/lib/table/table-contract";
import type { PaginatedResponse } from "@/types/common";
import type {
  AdminManualProof,
  ManualProofStatus,
  PaymentSettings,
} from "@/features/admin-payments/types";

const PROOF_STATUSES: readonly ManualProofStatus[] = [
  "Pending",
  "Approved",
  "Rejected",
];

/**
 * Maps DataTable state onto the flat query of
 * `GET /admin/payments/manual?page=&pageSize=&status=&search=`.
 * The server fixes the ordering (Pending first, oldest first), so sort state
 * is intentionally not sent.
 */
export function toManualProofsQuery(
  params: DataTableQueryParams
): Record<string, string | number | undefined> {
  const statusRule = params.filters.find((rule) => rule.field === "status");
  const status = PROOF_STATUSES.find((value) => value === statusRule?.value);

  return {
    page: params.page,
    pageSize: params.pageSize,
    status,
    search: params.search?.trim() || undefined,
  };
}

let demoProofs: AdminManualProof[] = [
  {
    id: "proof-demo-1",
    userId: "seller-demo-1",
    userName: "منى إبراهيم",
    userEmail: "mona@example.com",
    userPhone: "01012345678",
    planCode: "home_refresh",
    planNameAr: "تجديد البيت",
    planNameEn: "Home Refresh",
    method: "InstaPay",
    amountEgp: 199,
    referenceNumber: "IPN-20261224-7781",
    screenshotUrl: "",
    status: "Pending",
    adminNote: null,
    reviewedAt: null,
    createdAt: "2026-12-24T08:15:00Z",
  },
];

let demoSettings: PaymentSettings = {
  instaPayAddress: "jadded@instapay",
  instaPayBeneficiary: "Jadded Marketplace",
  vodafoneCashNumber: "01000000000",
  manualReviewSlaTextAr: "خلال ٢–١٢ ساعة",
  manualReviewSlaTextEn: "Within 2–12 hours",
};

function reviewDemoProof(
  id: string,
  status: ManualProofStatus,
  adminNote: string | null
) {
  demoProofs = demoProofs.map((proof) =>
    proof.id === id
      ? { ...proof, status, adminNote, reviewedAt: new Date().toISOString() }
      : proof
  );
}

export const adminPaymentsApi = {
  listManualProofs: async (
    params: DataTableQueryParams
  ): Promise<PaginatedResponse<AdminManualProof>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyClientSideQuery(demoProofs, params, [
        "userName",
        "userEmail",
        "userPhone",
        "referenceNumber",
      ]);
    }

    return apiClient.get<PaginatedResponse<AdminManualProof>>(
      "/admin/payments/manual",
      { query: toManualProofsQuery(params) }
    );
  },

  /** Approves the proof and activates the subscription immediately. */
  approveProof: async (id: string, note?: string): Promise<void> => {
    const trimmed = note?.trim();
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      reviewDemoProof(id, "Approved", trimmed || null);
      return;
    }
    await apiClient.post<unknown>(
      `/admin/payments/manual/${encodeURIComponent(id)}/approve`,
      trimmed ? { note: trimmed } : {}
    );
  },

  /** Rejects the proof; the seller is notified with the reason. */
  rejectProof: async (id: string, reason: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      reviewDemoProof(id, "Rejected", reason.trim());
      return;
    }
    await apiClient.post<unknown>(
      `/admin/payments/manual/${encodeURIComponent(id)}/reject`,
      { reason: reason.trim() }
    );
  },

  getPaymentSettings: async (): Promise<PaymentSettings> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return demoSettings;
    return apiClient.get<PaymentSettings>("/admin/settings/payments");
  },

  updatePaymentSettings: async (
    body: PaymentSettings
  ): Promise<PaymentSettings> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoSettings = body;
      return demoSettings;
    }
    const saved = await apiClient.put<PaymentSettings | undefined>(
      "/admin/settings/payments",
      body
    );
    return saved ?? body;
  },
};
