"use client";

import { useMutation } from "@tanstack/react-query";
import { phoneVerificationApi } from "@/features/phone-verification/api/phone-verification-api";

export function useSendWhatsAppOtp() {
  return useMutation({
    mutationFn: () => phoneVerificationApi.sendOtp(),
    meta: { skipGlobalErrorToast: true },
  });
}

export function useVerifyWhatsAppOtp() {
  return useMutation({
    mutationFn: (code: string) => phoneVerificationApi.verifyOtp(code),
    meta: { skipGlobalErrorToast: true },
  });
}
