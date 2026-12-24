import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import {
  DEMO_MY_SUBSCRIPTION,
  DEMO_PAYMENT_OPTIONS,
  DEMO_PLANS,
} from "@/features/subscriptions/api/subscriptions-demo";
import type {
  CheckoutResponse,
  ManualProofResponse,
  MySubscription,
  PaymentOptions,
  PlansResponse,
  ProofScreenshot,
  SubmitManualProofPayload,
  SubscriptionStatus,
} from "@/features/subscriptions/types";

export const subscriptionsApi = {
  /** Public — active plans ordered by price, launch promo and boost price. */
  getPlans: async (): Promise<PlansResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return DEMO_PLANS;
    return apiClient.get<PlansResponse>("/subscriptions/plans");
  },

  getPaymentOptions: async (): Promise<PaymentOptions> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return DEMO_PAYMENT_OPTIONS;
    return apiClient.get<PaymentOptions>("/subscriptions/payment-options");
  },

  getMySubscription: async (): Promise<MySubscription> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return DEMO_MY_SUBSCRIPTION;
    return apiClient.get<MySubscription>("/subscriptions/me");
  },

  getSubscriptionStatus: async (id: string): Promise<SubscriptionStatus> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return {
        id,
        planCode: "home_refresh",
        status: "Active",
        paymentMethod: "Paymob",
        startsAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      };
    }
    return apiClient.get<SubscriptionStatus>(
      `/subscriptions/${encodeURIComponent(id)}`
    );
  },

  /** Starts an online checkout; the caller redirects to `checkoutUrl`. */
  checkout: async (body: {
    planCode: string;
    provider: string;
  }): Promise<CheckoutResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const subscriptionId = crypto.randomUUID();
      return {
        subscriptionId,
        provider: body.provider,
        checkoutUrl: `${window.location.origin}/subscription/callback?subscriptionId=${subscriptionId}`,
      };
    }
    return apiClient.post<CheckoutResponse>("/subscriptions/checkout", body);
  },

  uploadProofScreenshot: async (file: File): Promise<ProofScreenshot> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return {
        storageKey: `demo/payment-proofs/${crypto.randomUUID()}`,
        url: URL.createObjectURL(file),
      };
    }
    const formData = new FormData();
    formData.append("file", file);
    return apiClient.post<ProofScreenshot>(
      "/subscriptions/manual-proof/screenshot",
      formData,
      { timeoutMs: 30_000 }
    );
  },

  submitManualProof: async (
    body: SubmitManualProofPayload
  ): Promise<ManualProofResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const plan = DEMO_PLANS.plans.find((p) => p.code === body.planCode);
      return {
        proofId: `proof-demo-${crypto.randomUUID().slice(0, 8)}`,
        subscriptionId: `sub-demo-${crypto.randomUUID().slice(0, 8)}`,
        status: "Pending",
        amountEgp: plan?.monthlyPriceEgp ?? 0,
      };
    }
    return apiClient.post<ManualProofResponse>(
      "/subscriptions/manual-proof",
      body
    );
  },
};
