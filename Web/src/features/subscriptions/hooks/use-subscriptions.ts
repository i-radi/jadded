"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { subscriptionsApi } from "@/features/subscriptions/api/subscriptions-api";
import { subscriptionsKeys } from "@/features/subscriptions/api/query-keys";
import type {
  SubmitManualProofPayload,
  SubscriptionStatus,
} from "@/features/subscriptions/types";

export function usePlans() {
  return useQuery({
    queryKey: subscriptionsKeys.plans(),
    queryFn: () => subscriptionsApi.getPlans(),
    staleTime: 5 * 60 * 1000,
    meta: { silent: true },
  });
}

export function usePaymentOptions(enabled = true) {
  return useQuery({
    queryKey: subscriptionsKeys.paymentOptions(),
    queryFn: () => subscriptionsApi.getPaymentOptions(),
    enabled,
    meta: { silent: true },
  });
}

export function useMySubscription(enabled = true) {
  return useQuery({
    queryKey: subscriptionsKeys.me(),
    queryFn: () => subscriptionsApi.getMySubscription(),
    enabled,
    meta: { silent: true },
  });
}

/**
 * Polls `GET /subscriptions/{id}` every `pollIntervalMs` for as long as
 * `shouldPoll` (evaluated against the latest result) returns true.
 */
export function useSubscriptionStatus(
  id: string | null,
  options: {
    pollIntervalMs: number;
    shouldPoll: (data: SubscriptionStatus | undefined, error: unknown) => boolean;
  }
) {
  return useQuery({
    queryKey: subscriptionsKeys.status(id ?? ""),
    queryFn: () => subscriptionsApi.getSubscriptionStatus(id ?? ""),
    enabled: Boolean(id),
    staleTime: 0,
    refetchInterval: (query) =>
      options.shouldPoll(query.state.data, query.state.error)
        ? options.pollIntervalMs
        : false,
    meta: { silent: true },
  });
}

export function useCheckout() {
  return useMutation({
    mutationFn: (body: { planCode: string; provider: string }) =>
      subscriptionsApi.checkout(body),
    meta: { skipGlobalErrorToast: true },
  });
}

export function useUploadProofScreenshot() {
  return useMutation({
    mutationFn: (file: File) => subscriptionsApi.uploadProofScreenshot(file),
    meta: { skipGlobalErrorToast: true },
  });
}

export function useSubmitManualProof() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: SubmitManualProofPayload) =>
      subscriptionsApi.submitManualProof(body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: subscriptionsKeys.me() });
    },
  });
}
